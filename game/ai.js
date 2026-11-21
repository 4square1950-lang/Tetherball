/*
 * The AI opponent.
 *
 * The AI does not get its own physics. It drives exactly the intent structure a
 * human pad or keyboard produces -- a move target, an aim heading, a shot type
 * and a charge level -- and the match loop applies it through the same movement
 * and striking code a player goes through. What separates Expert from Easy is
 * how well it forecasts and how cleanly it times, never a shortcut.
 *
 * Forecasting is `tbPredict`, the same integrator the live ball runs, so the AI
 * is genuinely predicting rather than being told the answer. Difficulty then
 * degrades the forecast: `predictionError` blurs where it thinks the ball will
 * be, `reaction` delays when it may act on a new forecast, and `timingError`
 * shifts when it starts the swing.
 */

const TB_AI_PROFILES = {
  easy: {
    name: "Easy",
    reaction: .44,
    replan: .34,
    predictionError: 1.7,
    positionError: 2.3,
    aimNoise: .52,
    timingError: .1,
    powerControl: .48,
    commitChance: .7,
    reverseSense: .25,
    blockChance: .06,
    horizon: 1.6
  },
  normal: {
    name: "Normal",
    reaction: .28,
    replan: .22,
    predictionError: .85,
    positionError: 1.15,
    aimNoise: .27,
    timingError: .055,
    powerControl: .72,
    commitChance: .88,
    reverseSense: .6,
    blockChance: .12,
    horizon: 2.1
  },
  hard: {
    name: "Hard",
    reaction: .19,
    replan: .14,
    predictionError: .36,
    positionError: .52,
    aimNoise: .13,
    timingError: .028,
    powerControl: .88,
    commitChance: .96,
    reverseSense: .85,
    blockChance: .17,
    horizon: 2.6
  },
  expert: {
    name: "Expert",
    /* 130 ms is quick but human -- elite reaction time, not a machine's. */
    reaction: .13,
    replan: .1,
    predictionError: .15,
    positionError: .22,
    aimNoise: .06,
    timingError: .014,
    powerControl: .96,
    commitChance: .99,
    reverseSense: 1,
    blockChance: .2,
    horizon: 3
  }
};

const TB_AI_STRATEGIES = ["ATTACK", "REVERSE", "PLACEMENT", "POWER", "CONTROL", "DEFEND"];

function createAi(difficulty = "normal", sign = -1) {
  return {
    profile: TB_AI_PROFILES[difficulty] || TB_AI_PROFILES.normal,
    difficulty,
    sign,
    strategy: "DEFEND",
    reactionTimer: 0,
    replanTimer: 0,
    swingArmed: false,
    swingAt: 0,
    plan: null,
    moveTarget: new THREE.Vector3(),
    aim: 0,
    charge: .5,
    shot: "standard",
    lastStrategyChange: 0,
    noiseSeed: Math.random() * 1000
  };
}

function setAiDifficulty(ai, difficulty) {
  ai.difficulty = difficulty;
  ai.profile = TB_AI_PROFILES[difficulty] || TB_AI_PROFILES.normal;
}

/** Smooth, cheap noise so positioning errors drift rather than jitter. */
function tbAiNoise(ai, channel, time) {
  return Math.sin(time * (1.7 + channel * .53) + ai.noiseSeed + channel * 2.1)
    * Math.cos(time * (.9 + channel * .31) + ai.noiseSeed * .5);
}

/**
 * Pick a strategy. Everything it weighs is listed in one place: who is ahead on
 * wraps, which way the ball is already turning, how fast it is, how high it is,
 * where the opponent is standing and how much room is left to work with.
 */
function tbChooseStrategy(ai, context) {
  const { sim, self, opponent } = context;
  const sign = ai.sign;
  const advantage = sim.wrap * sign / sim.maxWrap;      // +1 about to win, -1 about to lose
  const spin = tbAngularVelocity(sim);
  const ballTurning = Math.sign(spin) || sign;
  const goingMyWay = ballTurning === sign;
  const speed = sim.velocity.length();
  const sense = ai.profile.reverseSense;

  /* No forecast yet, or the ball is running away: get set for the return. */
  if (!ai.plan) return "DEFEND";

  /* Losing badly and the ball is still winding the wrong way -- must turn it. */
  if (!goingMyWay && advantage < -.28 * sense) return "REVERSE";

  /* Nearly won: keep the rotation, do not gamble on a big swing. */
  if (goingMyWay && advantage > .58) return speed > 26 ? "CONTROL" : "ATTACK";

  /* A fast ball going the wrong way needs the impulse, not finesse. */
  if (!goingMyWay && speed > 24) return "POWER";

  /* Opponent camped on the ball's return line: make it awkward instead. */
  if (opponent) {
    const openness = Math.abs(opponent.position.z - ai.plan.z) + Math.abs(opponent.position.x - ai.plan.x);
    if (goingMyWay && openness < 3.4 && sense > .4) return "PLACEMENT";
  }

  /* A slow ball in a neutral position is a free chance to build a wrap. */
  if (goingMyWay && speed < 17) return "ATTACK";
  if (goingMyWay) return advantage > .2 ? "CONTROL" : "ATTACK";
  return sense > .55 ? "REVERSE" : "POWER";
}

/** Shot type, charge and aim for the chosen strategy. */
function tbPlanShot(ai, context, strategy) {
  const { sim, self, opponent } = context;
  const sign = ai.sign;
  const plan = ai.plan;
  /* Tangential heading at the contact point, turned the AI's winding way. */
  const orbit = Math.hypot(plan.x, plan.z) || 1;
  const tangentX = -plan.z / orbit * sign;
  const tangentZ = plan.x / orbit * sign;
  let aim = Math.atan2(tangentZ, tangentX);
  let shot = "standard";
  let charge = .6;

  if (strategy === "ATTACK") {
    shot = "standard";
    charge = .78;
  } else if (strategy === "POWER" || strategy === "REVERSE") {
    shot = "power";
    charge = 1;
  } else if (strategy === "CONTROL") {
    shot = "standard";
    charge = .42;
    /* Angle it slightly inward, which keeps the orbit tight and repeatable. */
    aim -= sign * .16;
  } else if (strategy === "PLACEMENT") {
    shot = "placement";
    charge = .6;
    /* Push the return wide or short of where the opponent is standing. */
    if (opponent) {
      const away = Math.atan2(plan.z - opponent.position.z, plan.x - opponent.position.x);
      aim += Math.max(-.5, Math.min(.5, Math.sin(away - aim) * .55));
    } else {
      aim += sign * .3;
    }
  } else {
    shot = "standard";
    charge = .55;
  }

  /* Power discipline: a weaker AI cannot hold a chosen charge steady. */
  const slop = 1 - ai.profile.powerControl;
  charge = Math.max(.18, Math.min(1, charge + (Math.random() - .5) * slop * .9));
  aim += (Math.random() - .5) * ai.profile.aimNoise;
  return { shot, charge, aim };
}

/**
 * One AI tick. Returns the intent the match loop feeds through the shared
 * movement and strike path.
 */
function updateAi(ai, context, delta, time) {
  const { sim, self, config } = context;
  const profile = ai.profile;
  const sign = ai.sign;
  ai.replanTimer -= delta;
  ai.reactionTimer -= delta;

  const intent = {
    moveTarget: ai.moveTarget,
    aim: ai.aim,
    strike: null,
    charge: ai.charge,
    shot: ai.shot,
    strategy: ai.strategy,
    targetPoint: ai.plan
  };

  if (!context.canPlay) {
    ai.swingArmed = false;
    /* Between points, drift back to a sensible resting spot. */
    ai.moveTarget.set(sign * 5.2, 0, 0);
    intent.aim = Math.atan2(0, -sign);
    return intent;
  }

  /* Re-forecast on the profile's own clock, not every frame. */
  if (ai.replanTimer <= 0) {
    ai.replanTimer = profile.replan;
    const reach = self.reach + .5;
    const window = tbFindStrikeWindow(sim, self.position, reach, self.strikeCeiling, profile.horizon);
    if (window) {
      const blur = profile.predictionError;
      const noiseX = tbAiNoise(ai, 1, time) * blur;
      const noiseZ = tbAiNoise(ai, 2, time) * blur;
      ai.plan = {
        x: window.x + noiseX,
        z: window.z + noiseZ,
        y: window.y,
        time: window.time,
        speed: window.speed
      };
      if (ai.reactionTimer <= -99) ai.reactionTimer = profile.reaction;
    } else {
      ai.plan = null;
    }
    /* A brand new threat costs the AI its reaction time before it may act. */
    if (ai.plan && !ai.swingArmed && ai.reactionTimer <= 0) ai.reactionTimer = profile.reaction * .5;

    const strategy = tbChooseStrategy(ai, context);
    if (strategy !== ai.strategy) {
      ai.strategy = strategy;
      ai.lastStrategyChange = time;
    }
    if (ai.plan) {
      const shot = tbPlanShot(ai, context, ai.strategy);
      ai.shot = shot.shot;
      ai.charge = shot.charge;
      ai.aim = shot.aim;
    }
  }

  /* Movement. Stand where the ball is going to be, backed off a little so the
     swing has room, then clamped into the AI's own legal half.
     The inner limit is set by the arm, not by taste: any closer and a swing at a
     ball near the pole would put the hand through the post, which is a foul. */
  const minStand = self.armSpan + config.poleRadius + .55;
  const maxStand = config.courtRadius - .6;
  let targetX;
  let targetZ;
  if (ai.plan) {
    /* Stand outside the ball's orbit, not inside it: the ball has to pass
       between the body and the pole, far enough out that a missed swing does not
       become illegal body contact, close enough in to still be within reach. */
    const orbit = Math.hypot(ai.plan.x, ai.plan.z) || 1;
    const standOff = Math.max(minStand, Math.min(maxStand, orbit + 1.9));
    targetX = ai.plan.x / orbit * standOff;
    targetZ = ai.plan.z / orbit * standOff;
  } else {
    /* No forecast: cover the ball's azimuth mirrored onto our own half, still
       outside its orbit so a ball that comes back cannot arrive at chest height. */
    const orbit = tbOrbitRadius(sim) || 4;
    const hold = Math.max(minStand, Math.min(maxStand, orbit + 1.9));
    const coverX = Math.abs(sim.position.x) * sign;
    const coverZ = sim.position.z;
    const length = Math.hypot(coverX, coverZ) || 1;
    targetX = coverX / length * hold;
    targetZ = coverZ / length * hold;
  }
  const drift = profile.positionError;
  targetX += tbAiNoise(ai, 3, time) * drift * .6;
  targetZ += tbAiNoise(ai, 4, time) * drift;

  /* Stay legal: own half, clear of the neutral strip, clear of the pole. */
  const guard = config.neutralHalfWidth + .55;
  targetX = sign > 0 ? Math.max(guard, targetX) : Math.min(-guard, targetX);
  const distance = Math.hypot(targetX, targetZ);
  if (distance > maxStand) {
    targetX *= maxStand / distance;
    targetZ *= maxStand / distance;
  }
  if (distance < minStand) {
    const scale = minStand / Math.max(.001, distance);
    targetX *= scale;
    targetZ *= scale;
    targetX = sign > 0 ? Math.max(guard, targetX) : Math.min(-guard, targetX);
  }
  /* Personal space. The plan says where the ball will be, but a ball that swings
     wider than forecast still has to pass in front of the chest rather than
     through it, so the held radius is always outside the orbit it has right now. */
  const clearRadius = Math.min(maxStand, tbOrbitRadius(sim) + 2);
  const held = Math.hypot(targetX, targetZ);
  if (held < clearRadius) {
    const scale = clearRadius / Math.max(.001, held);
    targetX *= scale;
    targetZ *= scale;
  }

  ai.moveTarget.set(targetX, 0, targetZ);
  intent.moveTarget = ai.moveTarget;
  intent.aim = ai.aim;
  intent.shot = ai.shot;
  intent.charge = ai.charge;
  intent.strategy = ai.strategy;
  intent.targetPoint = ai.plan;

  /* Swing. The windup has to start early enough that contact lands on the
     forecast moment, so the AI arms a swing `windup` seconds before impact. */
  if (ai.plan && ai.reactionTimer <= 0) {
    const windup = context.windupFor(ai.shot, ai.charge);
    const jitter = (Math.random() - .5) * profile.timingError * 2;
    const trigger = windup + jitter;
    const reachable = ai.plan.y <= self.strikeCeiling;
    if (!ai.swingArmed && reachable && ai.plan.time <= trigger) {
      if (Math.random() <= profile.commitChance) {
        /* A last-moment brace instead of a swing when the ball is very fast and
           the AI is already ahead -- killing pace beats trading it. */
        const advantage = sim.wrap * sign / sim.maxWrap;
        const fast = ai.plan.speed > 30;
        if (fast && advantage > .1 && Math.random() < profile.blockChance) {
          intent.strike = "block";
        } else {
          intent.strike = ai.shot;
        }
        ai.swingArmed = true;
      } else {
        /* Declined this chance -- a positioning error, not a physics handicap. */
        ai.swingArmed = true;
        ai.reactionTimer = profile.reaction * 1.6;
      }
    }
  }

  /* Re-arm once the threat has passed or the ball has gone away again. */
  if (ai.swingArmed && (!ai.plan || ai.plan.time > .55)) ai.swingArmed = false;
  return intent;
}

/**
 * The AI's serve. Aim is the tangent at its own position turned its winding way,
 * so a served ball starts orbiting toward its own wrap, and the delay gives the
 * toss a beat of hang time before the strike.
 */
function aiServePlan(ai, context) {
  const sign = ai.sign;
  const self = context.self;
  const orbit = Math.hypot(self.position.x, self.position.z) || 1;
  const tangentX = -self.position.z / orbit * sign;
  const tangentZ = self.position.x / orbit * sign;
  return {
    aim: Math.atan2(tangentZ, tangentX) + (Math.random() - .5) * ai.profile.aimNoise,
    charge: .62 + Math.random() * .3,
    shot: Math.random() < .35 ? "power" : "standard",
    delay: .35 + Math.random() * .5
  };
}
