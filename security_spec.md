# Vértice Firestore Security Specification

## 1. Data Invariants
1. Every document in `/rooms/{roomCode}` must have an alphanumeric uppercase ID matching `roomCode` (4–8 characters, `^[A-Z0-9]+$`).
2. Only signed-in users with verified emails (`request.auth.token.email_verified == true`) may create, update, or delete rooms.
3. No PII (emails, phone numbers, addresses) is stored inside `/rooms/{roomCode}`. Only `hostName` (≤ 18 chars), public display names inside `state.players`, and Firebase Auth UIDs (`hostId`, `playerIds`).
4. `playerIds` is strictly bounded to `1 <= playerIds.size() <= maxPlayers <= 4` and `playerCount == playerIds.size()`.
5. `createdAt`, `roomCode`, `isPrivate`, and `maxPlayers` are immutable after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. Public room listing (`allow list`) is enforced server-side: signed-in users can only list documents where `isPrivate == false` or `request.auth.uid in resource.data.playerIds`.
7. Only seated members can perform gameplay actions (`SWAP`, `PLAYING`, `GAME_OVER` transitions). Non-members can only join a `WAITING` room with available capacity.
8. Only the last seated member may delete a room document.
9. Default deny applies to all other paths, including `/test/connection`.

## 2. Dirty Dozen Adversarial Payloads
1. **Unauthenticated room create** -> `PERMISSION_DENIED`.
2. **Unverified email create** (`email_verified: false`) -> `PERMISSION_DENIED`.
3. **Host UID spoofing** (`hostId != request.auth.uid` on create) -> `PERMISSION_DENIED`.
4. **Shadow field injection** (adding `isAdmin: true` on create or update) -> `PERMISSION_DENIED`.
5. **Poisoned roomCode ID** (1KB string or lowercase/symbols) -> `PERMISSION_DENIED`.
6. **Oversized `hostName`** (> 18 chars) -> `PERMISSION_DENIED`.
7. **Invalid `maxPlayers`** (`maxPlayers: 10`) -> `PERMISSION_DENIED`.
8. **Private room list scrape** (querying `rooms` without filtering `isPrivate == false`) -> `PERMISSION_DENIED`.
9. **Non-member gameplay hijack** (updating `state` without being in `playerIds`) -> `PERMISSION_DENIED`.
10. **Non-host start game** (`WAITING -> SWAP` by non-host UID) -> `PERMISSION_DENIED`.
11. **Timestamp forgery** (`updatedAt` set to client date instead of `request.time`) -> `PERMISSION_DENIED`.
12. **Immutable field mutation** (changing `isPrivate`, `maxPlayers`, or `createdAt` on update) -> `PERMISSION_DENIED`.
