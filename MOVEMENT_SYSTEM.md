# Movement, Camera & Collision System (`MOVEMENT_SYSTEM.md`)

## 1. Frame-Rate-Independent Locomotion (`/src/utils/movementController.ts`)
Movement is decoupled from React and WebGL rendering into `stepPlayerLocomotion`:
- **Exponential Acceleration & Braking**: Input vectors (`WASD`, Arrow keys, or normalized analog virtual joystick values) blend smoothly toward target velocity (`4.05 m/s` walk, `6.55 m/s` sprint with `Shift`) using `1 - exp(-accelRate * dt)` (`accelRate = 14.5` while moving, `12.0` while decelerating).
- **Velocity-Aligned 3rd-Person Turning**: In `third_person`, `avatarYaw` smoothly interpolates (`lerpAngle` via `normalizeAngle`) toward the travel direction `atan2(-vx, -vz)` when moving, and tracks camera look yaw when standing still and turning. In `first_person`, `avatarYaw` tracks camera look yaw so mirror reflections match viewer orientation.
- **9-State Avatar Animation Machine**: Transitions smoothly between `idle`, `start_walk`, `walk`, `start_run`, `run`, `turn`, `stop`, `inspect`, and `wave` (`KeyH` or HUD button for live mirror hand-raise testing), synchronized to remote players via `toNetworkAnimState`.
- **Footstep Cadence**: Stride phase emits `didStep` events proportional to ground speed, triggering lightweight procedural Web Audio API marble footsteps (`storeAudio.ts`).

## 2. Occlusion-Safe Camera (`/src/utils/movementController.ts` & `Store3DView.tsx`)
- **First-Person Camera**: Positioned at eye height (`y + 1.66m`) with `MIRROR_ONLY_LAYER` disabled on the main camera so avatar geometry never clips the near plane.
- **Third-Person Camera Collision**: `resolveThirdPersonCameraPosition` ray-marches 12 steps along the camera boom (`3.15m` standard, `2.55m` in Fitting Mirror Studio) against perimeter walls (`bounds`) and tall interior `colliders` (`0.26m` sphere pad), smoothly pulling inward instead of clipping inside marble columns, walls, or racks.
- **Instant Teleport Snap**: Map teleports (`zone-*`), `focusShopperAtMirror`, and reset-to-entry set `snapCameraNextFrameRef.current = true` so the camera snaps directly to the destination rather than lerping through intermediate columns or floor slabs.

## 3. Multi-Floor Architecture & Collisions (`/src/utils/collision3d.ts` & `/src/utils/escalator.ts`)
- Ground floor, left architectural staircase (`NEO_TOKYO_STAIRS`), right smart proximity escalator (`DEFAULT_NEO_TOKYO_ESCALATOR`), and 2nd-floor walkable wings (`NEO_TOKYO_UPPER_ZONES`) prevent falling off mezzanine edges or walking on void corners.
- Floor-isolated collider boxes keep ground-floor racks separate from upper-floor display colliders.
- Every mirror object adds a proportional collidable plinth footprint so shoppers stand naturally in front of the glass without walking through it.
