/**
 * The roster: 48 players, each a fixed appearance, a stat line and a celebration.
 *
 * Every field here is authored rather than generated. A generated roster drifts
 * -- change the noise function and everyone's face moves -- and these are meant
 * to be recognisable, the same kid every time you come back to them.
 *
 * `look` indexes the shared tone tables in models.js so the 3D model, the grid
 * portrait and the info-panel figure all read as one character:
 *   skin  -> TB_SKIN_TONES     hair  -> TB_HAIR_TONES     style -> TB_HAIR_STYLES
 *
 * Stats are 1-10 and map onto the match in tbApplyCharacter (script.js). They are
 * deliberately a small effect: a spread wide enough to feel, narrow enough that
 * no one is unplayable.
 */

const TB_STAT_KEYS = ["spike", "serve", "control", "defense", "quickness"];

const TB_STAT_LABELS = {
  spike: "Spike",
  serve: "Serve",
  control: "Ball Control",
  defense: "Defense",
  quickness: "Quickness"
};

/* Shirt palette. Kept small on purpose so the roster looks like one playground
   and not a paint catalogue. */
const TB_KIT = {
  red: 0xd8352a,
  blue: 0x2f7fd0,
  yellow: 0xf6c516,
  green: 0x2fa15a,
  purple: 0x7d4fc4,
  orange: 0xe4762a,
  teal: 0x18a3a3,
  pink: 0xd44f8c,
  slate: 0x3b4654,
  cream: 0xf7f9fb,
  ink: 0x18202a
};

/**
 * `s` skin, `h` hair tone, `st` hair style, `kit` shirt, `trim` secondary,
 * `f` female build, `acc` accessory. Stats in TB_STAT_KEYS order.
 */
function tbPlayer(id, name, tagline, look, stats, celebration) {
  const [spike, serve, control, defense, quickness] = stats;
  return {
    id,
    name,
    tagline,
    look: {
      skin: look.s,
      hair: look.h,
      style: look.st,
      primary: look.kit,
      secondary: look.trim ?? TB_KIT.cream,
      female: look.f === true,
      accessory: look.acc ?? null,
      referenceKit: look.referenceKit === true
    },
    stats: { spike, serve, control, defense, quickness },
    celebration
  };
}

const TB_ROSTER = [
  tbPlayer("ada", "Ada Nunez", "Serves flat and mean.", { s: 4, h: 0, st: "ponytail", kit: 0x101e3e, trim: 0x101e3e, f: true, referenceKit: true }, [7, 9, 6, 5, 6], "fistPump"),
  tbPlayer("bo", "Bo Whitaker", "Never met a ball he wouldn't swing at.", { s: 0, h: 5, st: "short", kit: TB_KIT.blue, acc: "cap" }, [9, 5, 4, 4, 7], "airPunch"),
  tbPlayer("cass", "Cass Oyelaran", "Reads the wrap two laps ahead.", { s: 5, h: 0, st: "braids", kit: TB_KIT.yellow, trim: TB_KIT.ink, f: true }, [5, 6, 9, 8, 5], "slowClap"),
  tbPlayer("dev", "Devi Raman", "Short, quick, impossible to pass.", { s: 3, h: 0, st: "bun", kit: TB_KIT.green, f: true }, [4, 5, 7, 8, 10], "cartwheel"),
  tbPlayer("eli", "Eli Brandt", "Tallest reach on the blacktop.", { s: 1, h: 6, st: "flow", kit: TB_KIT.purple }, [8, 6, 5, 7, 3], "flex"),
  tbPlayer("fern", "Fernanda Ruiz", "Plays the rope, not the ball.", { s: 2, h: 1, st: "curls", kit: TB_KIT.orange, f: true }, [6, 7, 8, 6, 6], "spin"),
  tbPlayer("gus", "Gus Halvorsen", "Hits it like a screen door.", { s: 0, h: 7, st: "buzz", kit: TB_KIT.slate }, [10, 4, 3, 5, 5], "chestPound"),
  tbPlayer("hana", "Hana Sato", "Wins on placement alone.", { s: 1, h: 0, st: "short", kit: TB_KIT.teal, f: true }, [4, 8, 9, 6, 7], "bow"),
  tbPlayer("ike", "Ike Mensah", "Blocks everything at the pole.", { s: 5, h: 0, st: "afro", kit: TB_KIT.pink }, [6, 5, 6, 10, 5], "roof"),
  tbPlayer("jo", "Jo Fitzgerald", "Loud, fast, all elbows.", { s: 0, h: 5, st: "ponytail", kit: TB_KIT.red, f: true, acc: "headband" }, [7, 6, 5, 5, 9], "shuffle"),
  tbPlayer("kip", "Kip Delacroix", "Serve is a magic trick.", { s: 1, h: 3, st: "curls", kit: TB_KIT.blue, acc: "visor" }, [5, 10, 7, 4, 6], "tipHat"),
  tbPlayer("lena", "Lena Kowalczyk", "Patient. Waits you out.", { s: 0, h: 6, st: "braids", kit: TB_KIT.yellow, trim: TB_KIT.ink, f: true }, [5, 6, 8, 9, 5], "armsCrossed"),
  tbPlayer("moss", "Moss Attwater", "Beanie on in every weather.", { s: 1, h: 2, st: "short", kit: TB_KIT.green, acc: "beanie" }, [7, 7, 6, 6, 6], "robot"),
  tbPlayer("nia", "Nia Beaumont", "Hits the seam every time.", { s: 4, h: 0, st: "bun", kit: TB_KIT.purple, f: true }, [8, 7, 7, 5, 6], "pointSky"),
  tbPlayer("ozzy", "Ozzy Pereira", "Spins it both directions.", { s: 3, h: 1, st: "flow", kit: TB_KIT.orange }, [6, 8, 8, 5, 7], "spin"),
  tbPlayer("pia", "Pia Lindqvist", "Glasses on, ice cold.", { s: 0, h: 5, st: "short", kit: TB_KIT.teal, f: true, acc: "glasses" }, [5, 7, 9, 7, 5], "slowClap"),
  tbPlayer("quinn", "Quinn Abara", "Left-handed and proud of it.", { s: 5, h: 0, st: "buzz", kit: TB_KIT.pink }, [8, 6, 6, 6, 7], "fistPump"),
  tbPlayer("ravi", "Ravi Chatterjee", "Never off balance.", { s: 3, h: 0, st: "short", kit: TB_KIT.slate }, [6, 6, 9, 8, 6], "armsCrossed"),
  tbPlayer("sage", "Sage Toivonen", "Jumps out of the gym.", { s: 0, h: 7, st: "flow", kit: TB_KIT.red, f: true }, [9, 5, 5, 6, 8], "backflip"),
  tbPlayer("tev", "Tevita Faleolo", "Immovable under the pole.", { s: 4, h: 0, st: "bun", kit: TB_KIT.blue }, [9, 5, 4, 9, 3], "chestPound"),
  tbPlayer("uma", "Uma Sandoval", "Fastest hands out here.", { s: 2, h: 1, st: "curls", kit: TB_KIT.yellow, trim: TB_KIT.ink, f: true }, [6, 7, 8, 5, 9], "shuffle"),
  tbPlayer("vik", "Vik Novak", "Cap backwards, serve forwards.", { s: 1, h: 4, st: "short", kit: TB_KIT.green, acc: "cap" }, [7, 9, 5, 5, 6], "tipHat"),
  tbPlayer("wren", "Wren Baptiste", "All defense, no panic.", { s: 4, h: 0, st: "braids", kit: TB_KIT.purple, f: true }, [4, 6, 8, 10, 6], "roof"),
  tbPlayer("xan", "Xan Petrov", "Big wind-up, bigger noise.", { s: 0, h: 1, st: "flow", kit: TB_KIT.orange }, [10, 5, 4, 4, 6], "airPunch"),
  tbPlayer("yuki", "Yuki Tanabe", "Textbook everything.", { s: 1, h: 0, st: "short", kit: TB_KIT.teal, f: true }, [6, 7, 8, 7, 7], "bow"),
  tbPlayer("zeke", "Zeke Alvarado", "Cannot be rushed.", { s: 2, h: 2, st: "buzz", kit: TB_KIT.pink }, [7, 6, 7, 8, 5], "flex"),
  tbPlayer("ari", "Ari Feldman", "Curls, glasses, wicked topspin.", { s: 0, h: 4, st: "curls", kit: TB_KIT.slate, acc: "glasses" }, [6, 8, 8, 5, 6], "robot"),
  tbPlayer("bex", "Bex Oduya", "Sprints to every ball.", { s: 5, h: 0, st: "ponytail", kit: TB_KIT.red, f: true }, [6, 5, 6, 7, 10], "cartwheel"),
  tbPlayer("cruz", "Cruz Montenegro", "Serve, spike, done.", { s: 3, h: 1, st: "short", kit: TB_KIT.blue }, [9, 8, 5, 4, 6], "pointSky"),
  tbPlayer("dot", "Dot Ferriday", "Smallest player, longest rallies.", { s: 0, h: 5, st: "bun", kit: TB_KIT.yellow, trim: TB_KIT.ink, f: true }, [3, 6, 10, 8, 7], "slowClap"),
  tbPlayer("emeka", "Emeka Nwosu", "Wraps it in four swings.", { s: 5, h: 0, st: "buzz", kit: TB_KIT.green }, [10, 6, 5, 5, 5], "chestPound"),
  tbPlayer("flor", "Flor Quintana", "Headband means business.", { s: 2, h: 0, st: "ponytail", kit: TB_KIT.purple, f: true, acc: "headband" }, [7, 6, 7, 7, 7], "fistPump"),
  tbPlayer("gil", "Gil Ashworth", "Slice serve, every time.", { s: 0, h: 6, st: "flow", kit: TB_KIT.orange }, [5, 10, 7, 5, 5], "tipHat"),
  tbPlayer("hugo", "Hugo Vasquez", "Wall with a ponytail.", { s: 2, h: 1, st: "ponytail", kit: TB_KIT.teal }, [6, 5, 7, 10, 4], "armsCrossed"),
  tbPlayer("indy", "Indy Marchetti", "Dances between points.", { s: 1, h: 2, st: "curls", kit: TB_KIT.pink, f: true }, [6, 7, 7, 6, 8], "shuffle"),
  tbPlayer("jem", "Jem Okonkwo", "Highest contact point out here.", { s: 4, h: 0, st: "afro", kit: TB_KIT.slate }, [9, 6, 6, 7, 4], "roof"),
  tbPlayer("kai", "Kai Lehmann", "Beanie, buzz, no wasted motion.", { s: 0, h: 7, st: "buzz", kit: TB_KIT.red, acc: "beanie" }, [7, 7, 7, 6, 6], "robot"),
  tbPlayer("lux", "Lux Berhane", "Turns defense into a spike.", { s: 4, h: 0, st: "braids", kit: TB_KIT.blue, f: true }, [8, 6, 7, 8, 6], "backflip"),
  tbPlayer("mira", "Mira Halloran", "Never the same serve twice.", { s: 0, h: 5, st: "flow", kit: TB_KIT.yellow, trim: TB_KIT.ink, f: true }, [6, 9, 8, 5, 6], "spin"),
  tbPlayer("nash", "Nash Trujillo", "Visor down, eyes up.", { s: 2, h: 1, st: "short", kit: TB_KIT.green, acc: "visor" }, [7, 8, 6, 6, 7], "pointSky"),
  tbPlayer("opal", "Opal Sinclair", "Wins the long ones.", { s: 1, h: 6, st: "bun", kit: TB_KIT.purple, f: true }, [5, 6, 9, 9, 5], "bow"),
  tbPlayer("pax", "Pax Dubois", "Loves an impossible angle.", { s: 3, h: 1, st: "curls", kit: TB_KIT.orange }, [8, 7, 7, 5, 7], "airPunch"),
  tbPlayer("rue", "Rue Kaminski", "Glasses, patience, precision.", { s: 0, h: 5, st: "short", kit: TB_KIT.teal, f: true, acc: "glasses" }, [4, 8, 10, 7, 5], "slowClap"),
  tbPlayer("sol", "Sol Amankwah", "Jumps first, thinks later.", { s: 5, h: 0, st: "short", kit: TB_KIT.pink }, [9, 5, 5, 6, 8], "backflip"),
  tbPlayer("tam", "Tam Bergstrom", "Cap, buzz, granite defense.", { s: 0, h: 7, st: "buzz", kit: TB_KIT.slate, acc: "cap" }, [6, 6, 6, 10, 5], "roof"),
  tbPlayer("vera", "Vera Ilves", "Quietly beats everyone.", { s: 0, h: 6, st: "braids", kit: TB_KIT.red, f: true }, [7, 8, 8, 7, 6], "armsCrossed"),
  tbPlayer("wes", "Wes Okafor", "Serve you can hear indoors.", { s: 5, h: 0, st: "afro", kit: TB_KIT.blue }, [8, 9, 5, 5, 6], "flex"),
  tbPlayer("yara", "Yara Boulos", "Ends rallies early.", { s: 3, h: 0, st: "ponytail", kit: TB_KIT.yellow, trim: TB_KIT.ink, f: true }, [9, 7, 6, 5, 7], "fistPump"),
  tbPlayer("zuri", "Zuri Mwangi", "Headband, high socks, no mercy.", { s: 5, h: 0, st: "bun", kit: TB_KIT.green, f: true, acc: "headband" }, [7, 7, 8, 7, 8], "cartwheel")
];

/* Sort orders offered by the Sort By control, in the order the arrows cycle. */
const TB_ROSTER_SORTS = [
  { key: "alpha", label: "Alphabetical", compare: (a, b) => a.name.localeCompare(b.name) },
  { key: "spike", label: "Spike", compare: (a, b) => b.stats.spike - a.stats.spike || a.name.localeCompare(b.name) },
  { key: "serve", label: "Serve", compare: (a, b) => b.stats.serve - a.stats.serve || a.name.localeCompare(b.name) },
  { key: "control", label: "Ball Control", compare: (a, b) => b.stats.control - a.stats.control || a.name.localeCompare(b.name) },
  { key: "defense", label: "Defense", compare: (a, b) => b.stats.defense - a.stats.defense || a.name.localeCompare(b.name) },
  { key: "quickness", label: "Quickness", compare: (a, b) => b.stats.quickness - a.stats.quickness || a.name.localeCompare(b.name) },
  { key: "overall", label: "Overall", compare: (a, b) => tbOverall(b) - tbOverall(a) || a.name.localeCompare(b.name) }
];

/** The five stats added up: what the grid means by "Overall". */
function tbOverall(player) {
  return TB_STAT_KEYS.reduce((total, key) => total + player.stats[key], 0);
}

function tbFindPlayer(id) {
  return TB_ROSTER.find((player) => player.id === id) || TB_ROSTER[0];
}

function tbRosterSorted(sortKey) {
  const sort = TB_ROSTER_SORTS.find((entry) => entry.key === sortKey) || TB_ROSTER_SORTS[0];
  return [...TB_ROSTER].sort(sort.compare);
}

/** A different character to the one passed, for filling an empty opponent slot. */
function tbRandomOpponent(excludeId) {
  const pool = TB_ROSTER.filter((player) => player.id !== excludeId);
  return pool[Math.floor(Math.random() * pool.length)];
}
