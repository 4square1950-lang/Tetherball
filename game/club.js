"use strict";

const TB_CLANS = [
  { id: "blacktop", name: "Blacktop Union", mark: "◆", motto: "Built on the schoolyard", roster: [0, 3, 7, 8] },
  { id: "pole", name: "North Pole Club", mark: "◎", motto: "One lap at a time", roster: [1, 5, 9, 12] },
  { id: "afterhours", name: "After Hours", mark: "✦", motto: "Last court under the lights", roster: [2, 6, 10, 15] }
];
const TB_MASCOTS = Array.from("🦊🐼🐯🦁🐸🐵🐨🐰🐲🦄🦉🐺🐻🐧🦋🐙🦕🐝🦜🦩🐬🦈🐢🦝🐹🐱🐶🐮🦅🐴🐘🦔");
const TB_MASCOT_NAMES = "Fox,Panda,Tiger,Lion,Frog,Monkey,Koala,Rabbit,Dragon,Unicorn,Owl,Wolf,Bear,Penguin,Butterfly,Octopus,Dinosaur,Bee,Parrot,Flamingo,Dolphin,Shark,Turtle,Raccoon,Hamster,Cat,Dog,Cow,Eagle,Horse,Elephant,Hedgehog".split(",");
const TB_CPU_RATING = { easy: 900, normal: 1050, hard: 1200, expert: 1350 };
const tbLeaguePoints = (wins) => wins * 3;
const tbClanTier = (points) => points >= 150 ? "Elite" : points >= 75 ? "Gold" : points >= 30 ? "Silver" : "Bronze";
const TB_TOUR_SHOP = [
  { id: "ribbon", mark: "⚑", name: "Blacktop ribbon", cost: 40 },
  { id: "pin", mark: "◈", name: "Night court pin", cost: 75 },
  { id: "patch", mark: "✧", name: "World Tour patch", cost: 120 }
];
const TB_PROFILE_DETAILS = "tetherballProfileDetailsV1";
function tbLoadDetails() {
  try {
    const saved = JSON.parse(localStorage.getItem(TB_PROFILE_DETAILS) || "{}");
    return { ...saved, follow: Array.isArray(saved?.follow) ? saved.follow : [], sets: Array.isArray(saved?.sets) ? saved.sets : [],
      venues: saved?.venues || {}, clanWins: saved?.clanWins || {} };
  } catch { return { follow: [], sets: [], venues: {}, clanWins: {} }; }
}
const tbDetails = tbLoadDetails();
let tbProfileView = "stats";
function tbSaveDetails() { try { localStorage.setItem(TB_PROFILE_DETAILS, JSON.stringify(tbDetails)); } catch {} }

function tbTrackResult(match, winner, human) {
  const stats = match.matchStats || {};
  const won = winner === human;
  const player = match.players[human];
  const opponent = match.players[1 - human];
  const stop = match.setup.mode === "campaign" ? match.setup.stop : -1;
  const entry = { court: TB_TOUR[stop]?.city || match.venue.name, opponent: opponent.name,
    score: match.games[human] + "–" + match.games[1 - human], won, hits: player.stats.hits };
  const venueStats = tbDetails.venues[entry.court] || { played: 0, wins: 0 };
  venueStats.played += 1;
  if (won) venueStats.wins += 1;
  tbDetails.venues[entry.court] = venueStats;
  tbDetails.sets.unshift(entry);
  tbDetails.sets.length = Math.min(tbDetails.sets.length, 24);
  tbDetails.longest = Math.max(tbDetails.longest || 0, stats.longestRally || 0);
  tbDetails.fastest = Math.max(tbDetails.fastest || 0, player.stats.fastest || 0);
  tbDetails.games = (tbDetails.games || 0) + match.games[human] + match.games[1 - human];
  tbDetails.fouls = (tbDetails.fouls || 0) + (stats.fouls?.filter((foul) => foul.player === human).length || 0);
  if (tbDetails.clan) {
    tbDetails.clanLosses ||= {};
    const tally = won ? tbDetails.clanWins : tbDetails.clanLosses;
    tally[tbDetails.clan] = (tally[tbDetails.clan] || 0) + 1;
  }
  if (!opponent.isHuman) {
    const previous = tbDetails.elo ?? 1000;
    const difficulty = opponent.ai?.difficulty || match.setup.players?.[1 - human]?.difficulty || match.setup.rules?.difficulty;
    const rated = TB_CPU_RATING[difficulty] ?? TB_CPU_RATING.normal;
    const expected = 1 / (1 + 10 ** ((rated - previous) / 400));
    tbDetails.elo = previous + Math.round(32 * (Number(won) - expected));
    tbDetails.ratedPlayed = (tbDetails.ratedPlayed || 0) + 1;
    tbDetails.ratedWins = (tbDetails.ratedWins || 0) + Number(won);
    tbDetails.ratedOpponents ||= {};
    const key = opponent.character.id;
    const row = tbDetails.ratedOpponents[key] || { name: opponent.name, played: 0, wins: 0, elo: rated };
    row.played += 1;
    row.wins += Number(!won);
    row.elo = rated;
    tbDetails.ratedOpponents[key] = row;
  }
  tbSaveDetails();
}

function tbAddStatRow(body, fields) {
  const row = document.createElement("tr");
  for (const value of fields) {
    const cell = document.createElement("td"); cell.textContent = value; row.append(cell);
  }
  body.append(row);
}
function tbRenderStats() {
  const hasDetails = tbDetails.sets.length > 0;
  const values = new Map([
    ["Local Elo", tbDetails.elo ?? 1000], ["Drills completed", (tbDetails.drills || []).length + " / 3"], ["Sets", tbCareer.played], ["Wins", tbCareer.wins], ["Win rate", (tbCareer.played ? Math.round(tbCareer.wins / tbCareer.played * 100) : 0) + "%"],
    ["Hits", tbCareer.hits], ["Cities won", tbCareer.wonStops.length + " / " + TB_TOUR.length],
    ["Games played", hasDetails ? tbDetails.games || 0 : "—"], ["Longest rally", hasDetails ? (tbDetails.longest || 0) + " hits" : "—"],
    ["Fastest hit", hasDetails ? (tbDetails.fastest || 0).toFixed(1) + " ft/s" : "—"], ["Fouls", hasDetails ? tbDetails.fouls || 0 : "—"],
    ["Tournament titles", tbDetails.titles || 0]
  ]);
  const grid = $("#statsGrid");
  grid.replaceChildren();
  for (const [label, value] of values) {
    const card = document.createElement("div");
    const term = document.createElement("dt"), result = document.createElement("dd");
    term.textContent = label; result.textContent = value; card.append(term, result); grid.append(card);
  }
  const sets = $("#statsSets"); sets.replaceChildren();
  for (const entry of tbDetails.sets) tbAddStatRow(sets, [entry.court, entry.opponent, entry.won ? "Win" : "Loss", entry.score, entry.hits]);
  const venues = $("#statsVenues"); venues.replaceChildren();
  for (const [name, result] of Object.entries(tbDetails.venues)) tbAddStatRow(venues, [name, result.played, result.wins, Math.round(result.wins / result.played * 100) + "%"]);
  $("#statsEmpty").textContent = tbCareer.played ? "Detailed results are saved for new sets." : "Play a set to start your match history.";
  $("#statsEmpty").hidden = hasDetails;
  $("#statsTables").hidden = !tbDetails.sets.length;
}

function tbRenderStandings() {
  const body = $("#standingRows");
  body.replaceChildren();
  const you = { name: tbCareer.name || tbCharacterForSlot(0).name, played: tbDetails.ratedPlayed || 0, wins: tbDetails.ratedWins || 0, elo: tbDetails.elo ?? 1000 };
  const rows = [you, ...Object.values(tbDetails.ratedOpponents || {})].sort((a,b) => b.wins - a.wins || (a.played - a.wins) - (b.played - b.wins) || b.elo - a.elo);
  rows.forEach(({ name, played, wins, elo }, index) => tbAddStatRow(body, [index + 1, name, played, wins, played - wins, tbLeaguePoints(wins), elo]));
}
let tbClanSelected = "blacktop";
let tbClanMode = "browse";
function tbRenderClans() {
  const picker = $("#clanPicker"); picker.replaceChildren();
  const isMine = tbClanMode === "mine";
  $("#clanBrowse").setAttribute("aria-pressed", String(!isMine));
  $("#clanMine").setAttribute("aria-pressed", String(isMine));
  if (!isMine) for (const item of TB_CLANS) {
    const button = document.createElement("button"); button.type = "button"; button.textContent = item.name;
    button.setAttribute("aria-pressed", String(tbClanSelected === item.id));
    button.addEventListener("click", () => { tbClanSelected = item.id; tbRenderClans(); picker.children[TB_CLANS.indexOf(item)].focus(); });
    picker.append(button);
  }
  const clan = TB_CLANS.find(({ id }) => id === (isMine ? tbDetails.clan : tbClanSelected));
  $("#clanEmpty").hidden = Boolean(clan);
  $("#clanDirectory").hidden = !clan;
  if (!clan) return;
  const joined = tbDetails.clan === clan.id;
  const wins = tbDetails.clanWins[clan.id] || 0, losses = tbDetails.clanLosses?.[clan.id] || 0;
  const points = tbLeaguePoints(wins);
  $("#clanCrest").textContent = clan.mark;
  $("#clanName").textContent = clan.name;
  $("#clanLine").textContent = tbClanTier(points) + " · " + clan.motto;
  $("#clanTotals").textContent = points + " points · " + wins + " wins · " + losses + " losses · " + (clan.roster.length + Number(joined)) + " members";
  const button = $("#clanAction");
  button.textContent = joined ? "Leave clan" : tbDetails.clan ? "Switch clan" : "Join clan";
  button.onclick = () => {
    tbDetails.clan = joined ? "" : clan.id;
    tbClanSelected = clan.id; tbClanMode = joined ? "browse" : "mine";
    tbSaveDetails(); tbRenderClans(); button.focus();
  };
  const body = $("#clanRoster"); body.replaceChildren();
  const rows = clan.roster.map((index) => [TB_ROSTER[index].name, "CPU", "—", "—", "—"]);
  if (joined) rows.unshift([tbCareer.name || tbCharacterForSlot(0).name, "You", wins, losses, points]);
  rows.forEach((row, i) => tbAddStatRow(body, [i + 1, ...row]));
}

function tbProfileAwards() {
  return [
    { mark: "◉", name: "First Serve", earned: tbCareer.played > 0, detail: "Finish a set" },
    { mark: "★", name: "First Win", earned: tbCareer.wins > 0, detail: "Win a set" },
    { mark: "⚑", name: "Road Tested", earned: tbCareer.wonStops.length >= 5, detail: "Win five cities" },
    { mark: "♛", name: "Tour Champion", earned: tbCareer.wonStops.length === TB_TOUR.length, detail: "Win the World Tour" },
    { mark: "◆", name: "Bracket Champion", earned: (tbDetails.titles || 0) > 0, detail: "Win a tournament" }
  ];
}
function tbProfileTiles(host, entries) {
  host.replaceChildren();
  for (const { mark, name, earned, detail } of entries) {
    const tile = document.createElement("div");
    tile.className = "profile-tile" + (earned ? " earned" : "");
    const icon = document.createElement("span"); icon.textContent = mark; icon.setAttribute("aria-hidden", "true");
    const title = document.createElement("b"); title.textContent = name;
    const caption = document.createElement("small"); caption.textContent = earned ? "Earned" : detail;
    tile.append(icon, title, caption); host.append(tile);
  }
}
function tbRenderShop() {
  const owned = Array.isArray(tbDetails.items) ? tbDetails.items : [];
  const coins = tbCareer.wins * 25 - TB_TOUR_SHOP.reduce((cost, item) => cost + (owned.includes(item.id) ? item.cost : 0), 0);
  $("#profileCoinCount").textContent = coins;
  const shop = $("#profileShop"); shop.replaceChildren();
  for (const item of TB_TOUR_SHOP) {
    const tile = document.createElement("div"); tile.className = "profile-tile";
    const mark = document.createElement("span"); mark.textContent = item.mark;
    const name = document.createElement("b"); name.textContent = item.name;
    const button = document.createElement("button"); button.type = "button"; button.className = "back-button";
    button.disabled = owned.includes(item.id) || item.cost > coins;
    button.textContent = owned.includes(item.id) ? "Owned" : "Buy · " + item.cost + " coins";
    button.addEventListener("click", () => {
      tbDetails.items = [...owned, item.id];
      tbSaveDetails(); tbRenderProfileExtras();
      document.querySelector('[data-profile-view="marketplace"]').focus();
    });
    tile.append(mark, name, button); shop.append(tile);
  }
}

function tbRenderProfileExtras() {
  const player = tbCharacterForSlot(0);
  const mascot = TB_MASCOTS[tbDetails.mascot];
  const avatar = $("#profileAvatar");
  avatar.replaceChildren();
  if (mascot) {
    avatar.textContent = mascot;
    avatar.setAttribute("aria-label", TB_MASCOT_NAMES[tbDetails.mascot]);
  } else {
    avatar.innerHTML = tbFigureSvg(player);
    avatar.setAttribute("aria-label", player.name);
  }
  $("#profileClanLabel").textContent = TB_CLANS.find(({ id }) => id === tbDetails.clan)?.name || "Independent";
  const youtube = $("#profileYouTube");
  youtube.hidden = !tbDetails.youtube;
  if (tbDetails.youtube) youtube.href = tbDetails.youtube;
  const following = tbDetails.follow.length;
  const followers = tbDetails.follow.filter((id) => ["ari", "bex", "dev"].includes(id)).length;
  $("#profileFollowingCount").textContent = following;
  $("#profileFollowerCount").textContent = followers;
  $("#profileFriendCount").textContent = followers;
  const tally = (count, singular) => count + " " + singular + (count === 1 ? "" : "s");
  $("#profileRecord").textContent = [tally(tbCareer.played, "set"), tally(tbCareer.wins, "win"), tally(tbCareer.hits, "hit")].join(" · ");
  $("#profileTourRecord").textContent = tbCareer.wonStops.length + " / " + TB_TOUR.length + " cities won";
  tbProfileTiles($("#profileTrophies"), tbProfileAwards());
  tbProfileTiles($("#profileItems"), [
    { mark: "●", name: "Practice ball", earned: true, detail: "" },
    { mark: "◎", name: "Tour wristband", earned: tbCareer.wonStops.includes(0), detail: "Win the first city" },
    { mark: "◆", name: "Club crest", earned: Boolean(tbDetails.clan), detail: "Join a clan" },
    { mark: "♛", name: "Gold tether", earned: tbCareer.wonStops.length === TB_TOUR.length, detail: "Win the World Tour" },
    ...TB_TOUR_SHOP.filter(({ id }) => tbDetails.items?.includes(id)).map((item) => ({ ...item, earned: true }))
  ]);
  tbRenderShop();
  const gallery = $("#profilePhotos"); gallery.replaceChildren();
  let photos = [];
  try { photos = JSON.parse(localStorage.getItem(TB_PAPER_IMAGE_KEY) || "[]"); } catch {}
  for (const [index, src] of (Array.isArray(photos) ? photos : []).entries()) {
    if (typeof src !== "string" || !src.startsWith("data:image/jpeg;base64,")) continue;
    const link = document.createElement("a"); link.href = src; link.download = "tetherball-match-" + (index + 1) + ".jpg";
    const img = new Image(); img.src = src; img.alt = index === 0 ? "Set photo from the court" : "Set winner"; link.append(img); gallery.append(link);
  }
  $("#profilePhotoEmpty").hidden = gallery.children.length > 0;
}

function tbShowProfileView(view) {
  tbProfileView = view;
  if (view === "recordings") void tbRenderCaptures();
  else tbCloseCapturePreview();
  for (const button of document.querySelectorAll("[data-profile-view]")) {
    button.setAttribute("aria-pressed", String(button.dataset.profileView === view));
  }
  for (const panel of document.querySelectorAll("[data-profile-panel]")) panel.hidden = panel.dataset.profilePanel !== view;
}
let tbConnectionView;
function tbRenderDirectory() {
  const input = $("#profileSearch");
  const query = input.value.trim().toLowerCase();
  const directory = $("#profileDirectory");
  directory.hidden = !query && !tbConnectionView;
  directory.replaceChildren();
  if (directory.hidden) return;
  const results = TB_ROSTER.filter((player) => {
    const following = tbDetails.follow.includes(player.id);
    if (tbConnectionView === "following" && !following) return false;
    if (["followers", "friends"].includes(tbConnectionView) && !(following && ["ari", "bex", "dev"].includes(player.id))) return false;
    return player.name.toLowerCase().includes(query);
  }).slice(0, 16);
  if (!results.length) { directory.textContent = "No players found"; return; }
  for (const player of results) {
    const row = document.createElement("div");
    const name = document.createElement("button"); name.type = "button"; name.textContent = player.name;
    name.addEventListener("click", () => {
      const dialog = $("#profilePersonDialog");
      $("#profilePersonName").textContent = player.name;
      $("#profilePersonPortrait").innerHTML = tbFigureSvg(player);
      dialog.showModal();
    });
    const follow = document.createElement("button"); follow.type = "button";
    follow.textContent = tbDetails.follow.includes(player.id) ? "Unfollow" : "Follow";
    follow.addEventListener("click", () => {
      tbDetails.follow = tbDetails.follow.includes(player.id) ? tbDetails.follow.filter((id) => id !== player.id) : [...tbDetails.follow, player.id];
      tbSaveDetails(); tbRenderProfileExtras(); tbRenderDirectory(); input.focus();
    });
    row.append(name, follow); directory.append(row);
  }
}
function tbInitProfileExtras() {
  $("#statsBtn").addEventListener("click", () => showScreen("stats"));
  $("#standingsBtn").addEventListener("click", () => showScreen("standings"));
  for (const button of document.querySelectorAll("[data-league-screen]")) {
    button.addEventListener("click", () => showScreen(button.dataset.leagueScreen));
  }
  $("#clanBrowse").addEventListener("click", () => { tbClanMode = "browse"; tbRenderClans(); });
  $("#clanMine").addEventListener("click", () => { tbClanMode = "mine"; tbRenderClans(); });
  $("#profileStatsLink").addEventListener("click", () => showScreen("stats"));
  $("#clansBtn").addEventListener("click", () => showScreen("clans"));
  $("#profileClanLink").addEventListener("click", () => showScreen("clans"));
  $("#profileClose").addEventListener("click", () => showScreen("menu"));
  const contacts=SportProfileSocial.create("tetherball",TB_ROSTER.map(player=>player.name),tbCareer.name||"Player",{inboxOnly:true});
  $("#profileSearch").parentElement.after(contacts);
  $("#profileSearch").addEventListener("input", tbRenderDirectory);
  for (const button of document.querySelectorAll("[data-connection]")) {
    button.addEventListener("click", () => {
      tbConnectionView = tbConnectionView === button.dataset.connection ? undefined : button.dataset.connection;
      for (const entry of document.querySelectorAll("[data-connection]")) entry.setAttribute("aria-expanded", String(entry.dataset.connection === tbConnectionView));
      tbRenderDirectory();
    });
  }
  for (const button of document.querySelectorAll("[data-profile-view]")) {
    button.addEventListener("click", () => tbShowProfileView(button.dataset.profileView));
  }
  const grid = $("#profileMascots");
  TB_MASCOTS.forEach((mark, index) => {
    const label = document.createElement("label");
    const input = document.createElement("input"); input.type = "radio"; input.name = "mascot"; input.value = index;
    const icon = document.createElement("span"); icon.textContent = mark;
    label.title = TB_MASCOT_NAMES[index]; input.setAttribute("aria-label", label.title);
    label.append(input, icon); grid.append(label);
  });
  tbShowProfileView(tbProfileView);
}
