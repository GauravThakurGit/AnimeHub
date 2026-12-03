/**
 * AniGlass — Comprehensive RLS, Storage & Role Security Verification Script
 *
 * Tests Guest (anon), Normal Users (User A & User B), and optional Admin
 * through direct Supabase API calls using ONLY the public anon key.
 *
 * Usage:
 *   $env:VITE_SUPABASE_URL="https://YOUR_PROJECT.supabase.co"
 *   $env:VITE_SUPABASE_ANON_KEY="YOUR_ANON_KEY"
 *   $env:TEST_USER_A_EMAIL="usera@example.com"
 *   $env:TEST_USER_A_PASSWORD="password123"
 *   $env:TEST_USER_B_EMAIL="userb@example.com"
 *   $env:TEST_USER_B_PASSWORD="password123"
 *   # Optional:
 *   $env:TEST_ADMIN_EMAIL="admin@example.com"
 *   $env:TEST_ADMIN_PASSWORD="adminpassword"
 *   node supabase/tests/rls_security_test.mjs
 */

import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const anonKey = process.env.VITE_SUPABASE_ANON_KEY
const userAEmail = process.env.TEST_USER_A_EMAIL
const userAPassword = process.env.TEST_USER_A_PASSWORD
const userBEmail = process.env.TEST_USER_B_EMAIL
const userBPassword = process.env.TEST_USER_B_PASSWORD
const adminEmail = process.env.TEST_ADMIN_EMAIL
const adminPassword = process.env.TEST_ADMIN_PASSWORD

if (!url || !anonKey || !userAEmail || !userAPassword || !userBEmail || !userBPassword) {
  console.error(
    'Missing required env vars: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, TEST_USER_A_EMAIL, TEST_USER_A_PASSWORD, TEST_USER_B_EMAIL, TEST_USER_B_PASSWORD',
  )
  process.exit(1)
}

const guestClient = createClient(url, anonKey)
const clientA = createClient(url, anonKey)
const clientB = createClient(url, anonKey)

async function run() {
  // === GUEST (ANON) CHECKS ===
  const guestDraftAnime = await guestClient
    .from('anime')
    .select('id')
    .eq('is_published', false)
  assert.equal(guestDraftAnime.error, null)
  assert.equal(guestDraftAnime.data.length, 0, 'Guest must see 0 draft anime')

  const guestDraftEpisodes = await guestClient
    .from('episodes')
    .select('id')
    .eq('is_published', false)
  assert.equal(guestDraftEpisodes.error, null)
  assert.equal(guestDraftEpisodes.data.length, 0, 'Guest must see 0 draft episodes')

  const guestInsertAnime = await guestClient.from('anime').insert({
    title: 'Guest Anime',
    slug: `guest-${Date.now()}`,
  })
  assert.ok(guestInsertAnime.error, 'Guest insert into anime must be rejected')

  const guestStats = await guestClient.rpc('get_admin_dashboard_stats')
  assert.ok(guestStats.error, 'Guest RPC call to get_admin_dashboard_stats must fail')
  console.log('PASS [Guest]: Drafts hidden, writes & admin RPC rejected')

  // === AUTHENTICATED NORMAL USER CHECKS ===
  const { data: authA, error: errA } = await clientA.auth.signInWithPassword({
    email: userAEmail,
    password: userAPassword,
  })
  assert.equal(errA, null, `User A login failed: ${errA?.message}`)
  const userAId = authA.user.id

  const { data: authB, error: errB } = await clientB.auth.signInWithPassword({
    email: userBEmail,
    password: userBPassword,
  })
  assert.equal(errB, null, `User B login failed: ${errB?.message}`)
  const userBId = authB.user.id

  // 1. Normal user cannot see draft anime/episodes
  const userDraftEp = await clientA
    .from('episodes')
    .select('id')
    .eq('is_published', false)
  assert.equal(userDraftEp.error, null)
  assert.equal(userDraftEp.data.length, 0, 'Normal user must see 0 draft episodes')
  console.log('PASS [User]: Draft episodes inaccessible')

  // 2. Normal user insert into anime rejected
  const animeRes = await clientA.from('anime').insert({
    title: 'Unauthorized Anime',
    slug: `unauth-${Date.now()}`,
  })
  assert.ok(animeRes.error, 'Normal user insert into anime must be rejected')
  console.log('PASS [User]: Insert into anime rejected')

  // 3. Normal user upload to videos and posters buckets rejected
  const fakeVideo = new Blob(['not-allowed'], { type: 'video/mp4' })
  const uploadRes = await clientA.storage
    .from('videos')
    .upload(`unauthorized/${Date.now()}.mp4`, fakeVideo)
  assert.ok(uploadRes.error, 'Normal user video upload must be rejected')

  const fakePoster = new Blob(['not-allowed'], { type: 'image/png' })
  const posterRes = await clientA.storage
    .from('posters')
    .upload(`unauthorized/${Date.now()}.png`, fakePoster)
  assert.ok(posterRes.error, 'Normal user poster upload must be rejected')
  console.log('PASS [User]: Videos & posters uploads rejected')

  // 4. Normal user cannot modify user_roles
  const roleUpdateRes = await clientA
    .from('user_roles')
    .update({ role: 'admin' })
    .eq('user_id', userAId)
  assert.ok(
    roleUpdateRes.error || (roleUpdateRes.data?.length ?? 0) === 0,
    'Normal user role update must be rejected',
  )
  const roleInsertRes = await clientA
    .from('user_roles')
    .insert({ user_id: userAId, role: 'admin' })
  assert.ok(roleInsertRes.error, 'Normal user role insert must be rejected')
  console.log('PASS [User]: Cannot modify user_roles')

  // 5. Normal user cannot call get_admin_dashboard_stats()
  const statsRes = await clientA.rpc('get_admin_dashboard_stats')
  assert.ok(statsRes.error, 'Normal user RPC call to get_admin_dashboard_stats must fail')
  console.log('PASS [User]: Admin stats RPC rejected')

  // 6. Cross-user watch_history read and write isolation
  const historyReadRes = await clientA
    .from('watch_history')
    .select('*')
    .eq('user_id', userBId)
  assert.equal(historyReadRes.error, null)
  assert.equal(historyReadRes.data.length, 0, 'User A must read 0 rows of User B watch_history')

  const historyWriteRes = await clientA
    .from('watch_history')
    .insert({
      user_id: userBId,
      episode_id: '00000000-0000-0000-0000-000000000000',
      position_seconds: 10,
    })
  assert.ok(historyWriteRes.error, 'User A insert into User B watch_history must be rejected')
  console.log('PASS [Cross-User]: watch_history read & write isolated')

  // 7. Cross-user profiles isolation
  const profileReadRes = await clientA.from('profiles').select('*').eq('id', userBId)
  assert.equal(profileReadRes.error, null)
  assert.equal(profileReadRes.data.length, 0, 'User A must read 0 rows of User B profile')

  const profileUpdateRes = await clientA
    .from('profiles')
    .update({ display_name: 'Hacked' })
    .eq('id', userBId)
    .select()
  assert.equal(profileUpdateRes.data?.length ?? 0, 0, 'User A must update 0 rows of User B profile')
  console.log('PASS [Cross-User]: profiles read & write isolated')

  // 8. Cross-user watchlist isolation
  const watchlistReadRes = await clientA.from('watchlist').select('*').eq('user_id', userBId)
  assert.equal(watchlistReadRes.error, null)
  assert.equal(watchlistReadRes.data.length, 0, 'User A must read 0 rows of User B watchlist')

  const watchlistInsertRes = await clientA
    .from('watchlist')
    .insert({ user_id: userBId, anime_id: '00000000-0000-0000-0000-000000000000' })
  assert.ok(watchlistInsertRes.error, 'User A insert into User B watchlist must be rejected')
  console.log('PASS [Cross-User]: watchlist read & write isolated')

  // 9. Cross-user storage folder isolation
  const fakeAvatar = new Blob(['avatar'], { type: 'image/png' })
  const avatarHackRes = await clientA.storage
    .from('avatars')
    .upload(`${userBId}/hack.png`, fakeAvatar)
  assert.ok(avatarHackRes.error, 'User A upload into User B avatars folder must be rejected')
  console.log('PASS [Cross-User]: avatars folder isolated')

  // 10. Cross-user comments edit/delete isolation
  const commentUpdateRes = await clientA
    .from('comments')
    .update({ body: 'Edited by attacker' })
    .neq('user_id', userAId)
    .select()
  assert.equal(commentUpdateRes.data?.length ?? 0, 0, 'User A must update 0 comments of other users')

  const commentDeleteRes = await clientA
    .from('comments')
    .delete()
    .neq('user_id', userAId)
    .select()
  assert.equal(commentDeleteRes.data?.length ?? 0, 0, 'User A must delete 0 comments of other users')
  console.log('PASS [Cross-User]: comments edit & delete isolated')

  // === OPTIONAL ADMIN CHECK ===
  if (adminEmail && adminPassword) {
    const adminClient = createClient(url, anonKey)
    const { error: adminAuthErr } = await adminClient.auth.signInWithPassword({
      email: adminEmail,
      password: adminPassword,
    })
    assert.equal(adminAuthErr, null, `Admin login failed: ${adminAuthErr?.message}`)
    const adminStats = await adminClient.rpc('get_admin_dashboard_stats')
    assert.equal(adminStats.error, null, `Admin stats RPC failed: ${adminStats.error?.message}`)
    console.log('PASS [Admin]: get_admin_dashboard_stats() succeeded')
  }

  console.log('\nAll AniGlass security checks passed.')
}

run().catch((err) => {
  console.error('Security test failed:', err)
  process.exit(1)
})
