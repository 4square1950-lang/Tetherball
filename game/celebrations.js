/**
 * Win celebrations, one per character.
 *
 * These pose the same rig the swing solver uses (`model.userData.rig`), so a
 * celebration is just a function of time writing rotations -- no animation
 * clips, no extra skeleton, and it composes with the existing rest pose because
 * the match loop stops calling tbResetPose while one is running.
 *
 * Every pose is authored around a body that stands at rest facing -Z, and every
 * one returns the rig to something close to neutral by the end, so play can
 * resume from the finish without a visible snap.
 */

const TB_TAU = Math.PI * 2;

function tbSet(group, x, y, z) {
  group.rotation.set(x, y, z);
}

/*
 * Height of the point a tumbling body turns around, measured up from the feet.
 * The body group's origin is on the ground between them, so rotating it directly
 * swings the head down through the court -- a 5.6 ft figure turning about its
 * feet buries its shoulders two feet deep halfway round.
 *
 * The value is set by the longest reach from the pivot, not by mid-body: these
 * poses put the arms overhead, so the far point is the hands at about 7.3 ft, and
 * anything lower than half of that swings them underground a quarter of the way
 * round. Measured with a world bounding box over the whole routine, 3.6 keeps
 * every vertex at or above the surface.
 */
const TB_SPIN_PIVOT = 3.6;

/**
 * Rotate the whole body about a point `height` up its own length rather than
 * about the group origin. The offset is the standard rotate-about-a-point
 * translation, P - R*P, plus any extra `lift` for air.
 */
function tbSpinAbout(rig, axis, angle, height, lift = 0) {
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  if (axis === "z") {
    tbSet(rig.body, 0, 0, angle);
    rig.body.position.set(height * sin, height * (1 - cos) + lift, 0);
  } else {
    tbSet(rig.body, angle, 0, 0);
    rig.body.position.set(0, height * (1 - cos) + lift, -height * sin);
  }
}

/** Ease that starts fast and settles, for anything that lands. */
function tbSettle(u) {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
}

/**
 * `pose(rig, time, progress, body)` where time is seconds since the start and
 * progress runs 0..1 across `duration`. Anything not touched keeps its rest pose.
 */
const TB_CELEBRATIONS = {
  fistPump: {
    label: "Fist Pump",
    duration: 2.4,
    pose(rig, time) {
      const beat = Math.abs(Math.sin(time * 5.2));
      tbSet(rig.armRight, -2.5 - beat * .5, 0, .5);
      tbSet(rig.foreRight, -1.7 - beat * .7, 0, 0);
      tbSet(rig.armLeft, .2, 0, -.5);
      tbSet(rig.foreLeft, -1.1, 0, 0);
      tbSet(rig.torso, -.08 - beat * .07, .12, 0);
      rig.body.position.y = beat * .16;
    }
  },

  airPunch: {
    label: "Air Punches",
    duration: 2.6,
    pose(rig, time) {
      const phase = Math.sin(time * 7);
      const other = Math.sin(time * 7 + Math.PI);
      tbSet(rig.armRight, -1.5 + phase * .9, 0, .35);
      tbSet(rig.foreRight, -1.9 - phase * .8, 0, 0);
      tbSet(rig.armLeft, -1.5 + other * .9, 0, -.35);
      tbSet(rig.foreLeft, -1.9 - other * .8, 0, 0);
      tbSet(rig.torso, -.1, phase * .22, 0);
      rig.body.position.y = Math.abs(phase) * .1;
    }
  },

  slowClap: {
    label: "Slow Clap",
    duration: 2.6,
    pose(rig, time) {
      const clap = (Math.sin(time * 4.4) + 1) / 2;
      tbSet(rig.armRight, -1.15, 0, .95 - clap * .55);
      tbSet(rig.armLeft, -1.15, 0, -.95 + clap * .55);
      tbSet(rig.foreRight, -1.5, 0, 0);
      tbSet(rig.foreLeft, -1.5, 0, 0);
      tbSet(rig.head, -.12 + clap * .08, 0, 0);
      rig.body.position.y = 0;
    }
  },

  chestPound: {
    label: "Chest Pound",
    duration: 2.5,
    pose(rig, time) {
      const hit = Math.abs(Math.sin(time * 6.4));
      tbSet(rig.armRight, -.9 - hit * .5, 0, .95);
      tbSet(rig.foreRight, -2.3 - hit * .3, 0, 0);
      tbSet(rig.armLeft, -.9 - hit * .5, 0, -.95);
      tbSet(rig.foreLeft, -2.3 - hit * .3, 0, 0);
      tbSet(rig.torso, .12 - hit * .16, 0, 0);
      tbSet(rig.head, -.2 * hit, 0, 0);
      rig.body.position.y = hit * .05;
    }
  },

  flex: {
    label: "Double Flex",
    duration: 2.4,
    pose(rig, time) {
      const held = tbSettle(time / .5);
      const shake = Math.sin(time * 16) * .03 * held;
      tbSet(rig.armRight, -.5, 0, 1.35 * held);
      tbSet(rig.foreRight, -2.5 * held + shake, 0, 0);
      tbSet(rig.armLeft, -.5, 0, -1.35 * held);
      tbSet(rig.foreLeft, -2.5 * held - shake, 0, 0);
      tbSet(rig.torso, -.06, Math.sin(time * 1.6) * .18, 0);
      rig.body.position.y = 0;
    }
  },

  bow: {
    label: "Takes a Bow",
    duration: 2.6,
    pose(rig, time, progress) {
      const dip = Math.sin(Math.min(1, progress * 1.6) * Math.PI);
      tbSet(rig.torso, dip * .95, 0, 0);
      tbSet(rig.hips, dip * .12, 0, 0);
      tbSet(rig.armRight, -.3 - dip * .5, 0, 1.1 * dip + .2);
      tbSet(rig.armLeft, -.3 - dip * .5, 0, -1.1 * dip - .2);
      tbSet(rig.foreRight, -.4, 0, 0);
      tbSet(rig.foreLeft, -.4, 0, 0);
      tbSet(rig.head, -dip * .4, 0, 0);
      rig.body.position.y = -dip * .12;
    }
  },

  roof: {
    label: "Raise the Roof",
    duration: 2.5,
    pose(rig, time) {
      const push = (Math.sin(time * 5.6) + 1) / 2;
      tbSet(rig.armRight, -2.2 - push * .55, 0, .75);
      tbSet(rig.armLeft, -2.2 - push * .55, 0, -.75);
      tbSet(rig.foreRight, -.6 + push * .5, 0, 0);
      tbSet(rig.foreLeft, -.6 + push * .5, 0, 0);
      tbSet(rig.torso, -.12, 0, 0);
      rig.body.position.y = push * .12;
    }
  },

  pointSky: {
    label: "Points to the Sky",
    duration: 2.4,
    pose(rig, time) {
      const rise = tbSettle(time / .45);
      tbSet(rig.armRight, -2.85 * rise, 0, .18);
      tbSet(rig.foreRight, -.1, 0, 0);
      tbSet(rig.armLeft, .18, 0, -.2);
      tbSet(rig.foreLeft, -.55, 0, 0);
      tbSet(rig.head, -.5 * rise, 0, 0);
      tbSet(rig.torso, -.16 * rise, 0, 0);
      rig.body.position.y = Math.max(0, Math.sin(time * 3.2)) * .06;
    }
  },

  armsCrossed: {
    label: "Arms Crossed",
    duration: 2.4,
    pose(rig, time) {
      const fold = tbSettle(time / .4);
      tbSet(rig.armRight, -.95 * fold, 0, .8 * fold);
      tbSet(rig.foreRight, -2.2 * fold, .5 * fold, 0);
      tbSet(rig.armLeft, -.95 * fold, 0, -.8 * fold);
      tbSet(rig.foreLeft, -2.2 * fold, -.5 * fold, 0);
      tbSet(rig.head, -.06, Math.sin(time * 1.1) * .22, .05);
      rig.body.position.y = 0;
    }
  },

  tipHat: {
    label: "Tips the Cap",
    duration: 2.4,
    pose(rig, time, progress) {
      const reach = Math.sin(Math.min(1, progress * 1.5) * Math.PI);
      tbSet(rig.armRight, -1.5 - reach * 1.1, 0, .3);
      tbSet(rig.foreRight, -1.4 - reach * .8, 0, 0);
      tbSet(rig.armLeft, .16, 0, -.4);
      tbSet(rig.foreLeft, -.7, 0, 0);
      tbSet(rig.head, reach * .22, -reach * .2, 0);
      tbSet(rig.torso, -.05, -reach * .12, 0);
      rig.body.position.y = 0;
    }
  },

  shuffle: {
    label: "Dance Shuffle",
    duration: 3,
    pose(rig, time) {
      const step = Math.sin(time * 6.6);
      const sway = Math.sin(time * 3.3);
      tbSet(rig.armRight, -1.1 + step * .7, 0, .6);
      tbSet(rig.foreRight, -1.5 - step * .4, 0, 0);
      tbSet(rig.armLeft, -1.1 - step * .7, 0, -.6);
      tbSet(rig.foreLeft, -1.5 + step * .4, 0, 0);
      tbSet(rig.hips, 0, sway * .3, step * .1);
      tbSet(rig.torso, -.05, -sway * .22, 0);
      if (rig.legLeft) tbSet(rig.legLeft, Math.max(0, step) * .6, 0, 0);
      if (rig.legRight) tbSet(rig.legRight, Math.max(0, -step) * .6, 0, 0);
      rig.body.position.y = Math.abs(step) * .1;
    }
  },

  robot: {
    label: "The Robot",
    duration: 3,
    pose(rig, time) {
      /* Quantised time is what makes it read as a robot: the joints hold, then
         jump, rather than easing between poses. */
      const tick = Math.floor(time * 6) / 6;
      const flip = Math.floor(time * 3) % 2 === 0;
      tbSet(rig.armRight, flip ? -1.6 : -.6, 0, .9);
      tbSet(rig.foreRight, flip ? -2.2 : -.5, 0, 0);
      tbSet(rig.armLeft, flip ? -.6 : -1.6, 0, -.9);
      tbSet(rig.foreLeft, flip ? -.5 : -2.2, 0, 0);
      tbSet(rig.torso, 0, Math.sin(tick * 3) * .25, 0);
      tbSet(rig.head, 0, Math.sin(tick * 6) * .3, 0);
      rig.body.position.y = 0;
    }
  },

  spin: {
    label: "Spin Move",
    duration: 2.4,
    pose(rig, time, progress) {
      const spin = tbSettle(Math.min(1, progress * 1.3)) * TB_TAU;
      tbSet(rig.body, 0, spin, 0);
      tbSet(rig.armRight, -1.9, 0, .9);
      tbSet(rig.armLeft, -1.9, 0, -.9);
      tbSet(rig.foreRight, -.5, 0, 0);
      tbSet(rig.foreLeft, -.5, 0, 0);
      rig.body.position.y = Math.sin(Math.min(1, progress * 1.3) * Math.PI) * .12;
    }
  },

  cartwheel: {
    label: "Cartwheel",
    duration: 2.4,
    pose(rig, time, progress) {
      const arc = Math.min(1, progress * 1.25);
      tbSpinAbout(rig, "z", arc * TB_TAU, TB_SPIN_PIVOT, Math.sin(arc * Math.PI) * .3);
      tbSet(rig.armRight, -2.6, 0, .5);
      tbSet(rig.armLeft, -2.6, 0, -.5);
      tbSet(rig.foreRight, -.2, 0, 0);
      tbSet(rig.foreLeft, -.2, 0, 0);
      if (rig.legLeft) tbSet(rig.legLeft, 0, 0, .45);
      if (rig.legRight) tbSet(rig.legRight, 0, 0, -.45);
    }
  },

  backflip: {
    label: "Backflip",
    duration: 2.4,
    pose(rig, time, progress) {
      const crouch = Math.max(0, 1 - progress * 6);
      const arc = Math.min(1, Math.max(0, (progress - .16) * 1.5));
      /* The wind-up crouch sinks the body slightly; kept under the 0.1 ft the
         shoe soles already sit at, so the feet never dip below the surface. */
      tbSpinAbout(rig, "x", -arc * TB_TAU, TB_SPIN_PIVOT, Math.sin(arc * Math.PI) * .5 - crouch * .09);
      tbSet(rig.armRight, -2.4 * arc - .3, 0, .55);
      tbSet(rig.armLeft, -2.4 * arc - .3, 0, -.55);
      tbSet(rig.foreRight, -.9 + arc * .6, 0, 0);
      tbSet(rig.foreLeft, -.9 + arc * .6, 0, 0);
      if (rig.legLeft) tbSet(rig.legLeft, arc > 0 && arc < 1 ? -.9 : 0, 0, 0);
      if (rig.legRight) tbSet(rig.legRight, arc > 0 && arc < 1 ? -.9 : 0, 0, 0);
    }
  }
};

function tbCelebration(key) {
  return TB_CELEBRATIONS[key] || TB_CELEBRATIONS.fistPump;
}

function tbCelebrationLabel(key) {
  return tbCelebration(key).label;
}

/** Begin a celebration on a player model. Safe to call again to restart it. */
function tbStartCelebration(model, key) {
  if (!model || !model.userData.rig) return;
  model.userData.celebration = { key, time: 0, done: false };
}

/**
 * Advance a running celebration. Returns true while it owns the pose, so the
 * caller knows to skip its own idle posing this frame.
 */
function tbUpdateCelebration(model, delta) {
  const active = model && model.userData.celebration;
  if (!active || active.done) return false;
  const routine = tbCelebration(active.key);
  active.time += delta;
  const progress = active.time / routine.duration;
  const rig = model.userData.rig;
  routine.pose(rig, active.time, Math.min(1, progress), rig.body);
  if (progress >= 1) {
    active.done = true;
    /* Land square: a spin or a flip that ends mid-rotation looks like a bug. The
       whole position resets, not just y -- tbSpinAbout displaces x and z too. */
    rig.body.rotation.set(0, 0, 0);
    rig.body.position.set(0, 0, 0);
    tbSet(rig.hips, 0, 0, 0);
    tbSet(rig.torso, 0, 0, 0);
    tbSet(rig.head, 0, 0, 0);
    if (rig.legLeft) tbSet(rig.legLeft, 0, 0, 0);
    if (rig.legRight) tbSet(rig.legRight, 0, 0, 0);
    return false;
  }
  return true;
}

function tbClearCelebration(model) {
  if (!model || !model.userData) return;
  const rig = model.userData.rig;
  model.userData.celebration = null;
  if (!rig) return;
  rig.body.rotation.set(0, 0, 0);
  rig.body.position.set(0, 0, 0);
}

function tbCelebrationActive(model) {
  const active = model && model.userData && model.userData.celebration;
  return Boolean(active && !active.done);
}
