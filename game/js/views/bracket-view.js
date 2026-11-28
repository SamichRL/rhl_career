import { createTeamLogo } from "./team-logo.js";
import { createMatchCard } from "./match-view.js";
import { createMatch } from "../season-model.js";

export function createBracketView(elements) {
  let season;
  let bracketResizeObserver;
  function drawBracketConnections() {
    elements.bracketContent.querySelectorAll(".bracket-board").forEach((board) => {
      const columns = [...board.querySelectorAll(":scope > .bracket-column")];
      let svg = board.querySelector(":scope > .bracket-connections");
      if (!svg) {
        svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.classList.add("bracket-connections");
        svg.setAttribute("aria-hidden", "true");
        board.prepend(svg);
      }
      const bounds = board.getBoundingClientRect();
      svg.setAttribute("viewBox", `0 0 ${bounds.width} ${bounds.height}`);
      svg.replaceChildren();
      for (let index = 0; index < columns.length - 1; index += 1) {
        const fromCards = [...columns[index].querySelectorAll(":scope > .match-card")];
        const toCards = [...columns[index + 1].querySelectorAll(":scope > .match-card")];
        if (!fromCards.length || !toCards.length) continue;
        const matchPairs = fromCards.length > toCards.length
          ? fromCards.map((card) => [card, toCards[Math.min(
            toCards.length - 1,
            Math.floor((fromCards.indexOf(card) + 0.5) * toCards.length / fromCards.length)
          )]])
          : fromCards.flatMap((card, fromIndex) => {
            const firstTarget = Math.floor(fromIndex * toCards.length / fromCards.length);
            const lastTarget = Math.ceil((fromIndex + 1) * toCards.length / fromCards.length) - 1;
            return toCards.slice(firstTarget, lastTarget + 1).map((target) => [card, target]);
          });
        matchPairs.forEach(([fromCard, toCard]) => {
          const from = fromCard.getBoundingClientRect();
          const to = toCard.getBoundingClientRect();
          const startX = from.right - bounds.left;
          const startY = from.top + from.height / 2 - bounds.top;
          const endX = to.left - bounds.left;
          const endY = to.top + to.height / 2 - bounds.top;
          const midX = startX + (endX - startX) / 2;
          const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
          path.setAttribute("d", `M ${startX} ${startY} H ${midX} V ${endY} H ${endX}`);
          path.setAttribute("class", "bracket-connection");
          svg.append(path);
        });
      }
    });
    elements.bracketContent.querySelectorAll(".bracket-regional-playoffs .bracket-layout").forEach((layout) => {
      let svg = layout.querySelector(":scope > .bracket-final-connections");
      if (!svg) {
        svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.classList.add("bracket-final-connections");
        svg.setAttribute("aria-hidden", "true");
        layout.prepend(svg);
      }
      const bounds = layout.getBoundingClientRect();
      const width = Math.max(layout.scrollWidth, bounds.width);
      const height = Math.max(layout.scrollHeight, bounds.height);
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
      svg.style.width = `${width}px`;
      svg.style.height = `${height}px`;
      svg.replaceChildren();
      const finalCard = layout.querySelector(".bracket-destination > .match-card");
      const feederCards = [
        layout.querySelector(".upper-bracket-lane .bracket-column:last-child > .match-card"),
        layout.querySelector(".lower-bracket-lane .bracket-column:last-child > .match-card")
      ].filter(Boolean);
      if (!finalCard) return;
      const finalBounds = finalCard.getBoundingClientRect();
      const endX = finalBounds.left - bounds.left + layout.scrollLeft;
      const endY = finalBounds.top + finalBounds.height / 2 - bounds.top;
      feederCards.forEach((card) => {
        const cardBounds = card.getBoundingClientRect();
        const startX = cardBounds.right - bounds.left + layout.scrollLeft;
        const startY = cardBounds.top + cardBounds.height / 2 - bounds.top;
        const midX = startX + (endX - startX) / 2;
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", `M ${startX} ${startY} H ${midX} V ${endY} H ${endX}`);
        path.setAttribute("class", "bracket-connection");
        svg.append(path);
      });
    });
  }
  function findBracketMatch(stage, key, region = null, group = null) {
    const rounds = season.history.filter((round) => round.stage === stage);
    if (season.activeRound?.stage === stage) rounds.push(season.activeRound);
    for (const round of rounds) {
      const match = round.matches.find((item) =>
        item.key === key &&
        item.region === region &&
        item.group === group
      );
      if (match) return match;
    }
    return null;
  }
  function getTeamName(id, fallback) {
    return id ? season.teams.find((team) => team.id === id)?.name ?? fallback : fallback;
  }
  function getBracketOutcome(stage, key, outcome, region = null, group = null, fallback) {
    const match = findBracketMatch(stage, key, region, group);
    const teamId = match?.result?.[`${outcome}Id`];
    return getTeamName(teamId, fallback);
  }
  function createBracketMatchCard({
    stage,
    key,
    label,
    teamAId = null,
    teamBId = null,
    teamAName = "TBD",
    teamBName = "TBD",
    region = null,
    group = null
  }) {
    const match = findBracketMatch(stage, key, region, group);
    const resolvedTeamAId = match?.teamAId ?? teamAId ??
      season.teams.find((team) => team.name === teamAName)?.id ?? null;
    const resolvedTeamBId = match?.teamBId ?? teamBId ??
      season.teams.find((team) => team.name === teamBName)?.id ?? null;
    const resolvedTeamA = getTeamName(resolvedTeamAId, teamAName);
    const resolvedTeamB = getTeamName(resolvedTeamBId, teamBName);
    const bestOf = stage === "international_championship" ||
      (stage === "regional_playoffs" && key === "regional_grand_final")
      ? 7
      : 5;
    const cardMatch = match ? { ...match, label } : createMatch({
      id: key,
      key,
      label,
      region,
      group,
      teamAId: resolvedTeamAId,
      teamBId: resolvedTeamBId,
      bestOf,
      advantageA: stage === "regional_playoffs" && key === "regional_grand_final" ? 1 : 0
    });
    const animate = Boolean(
      match &&
      season.activeRound?.resultsReady &&
      season.activeRound.matches.includes(match)
    );
    const card = createMatchCard(cardMatch, season, {
      compact: true,
      animate,
      fallbackTeamAName: resolvedTeamA,
      fallbackTeamBName: resolvedTeamB,
      fallbackRegion: region ?? ""
    });
    card.dataset.stage = stage;
    card.dataset.matchKey = key;
    if (region) card.dataset.region = region;
    if (group) card.dataset.group = group;
    return card;
  }
  function getCardKey(card) {
    return [card.dataset.stage, card.dataset.matchKey, card.dataset.region, card.dataset.group].join("|");
  }
  function getBracketAdvancePaths(nextSeason) {
    const stage = nextSeason.activeRound?.stage;
    const roundIndex = nextSeason.stageRoundIndex;
    const paths = [];
    const add = (fromKey, outcome, toKey, region = null, group = null) => {
      paths.push({ stage, fromKey, outcome, toKey, region, group });
    };
    if (stage === "regional_playoffs") {
      ["NA", "EU"].forEach((region) => {
        if (roundIndex === 0) {
          [1, 2].forEach((semi) => {
            add(`upper_semi_${semi}`, "winner", "winners_final", region);
            add(`upper_semi_${semi}`, "loser", "losers_semi", region);
          });
        } else if (roundIndex === 1) {
          add("winners_final", "winner", "regional_grand_final", region);
          add("winners_final", "loser", "losers_final", region);
          add("losers_semi", "winner", "losers_final", region);
        } else if (roundIndex === 2) {
          add("losers_final", "winner", "regional_grand_final", region);
        }
      });
    } else if (stage === "regional_lcq" && roundIndex === 0) {
      ["NA", "EU"].forEach((region) => {
        add("upper_final", "loser", "lower_final", region);
        add("lower_semi", "winner", "lower_final", region);
      });
    } else if (stage === "international_groups" && roundIndex === 0) {
      ["A", "B"].forEach((group) => {
        [1, 2].forEach((semi) => {
          add(`group_${group}_upper_semi_${semi}`, "winner", `group_${group}_upper_final`, null, group);
          add(`group_${group}_upper_semi_${semi}`, "loser", `group_${group}_lower_final`, null, group);
        });
      });
    } else if (stage === "international_championship") {
      if (roundIndex === 0) {
        add("international_upper_final", "winner", "international_grand_final");
        add("international_upper_final", "loser", "international_lower_final");
        add("international_lower_qf_1", "winner", "international_lower_semi");
        add("international_lower_qf_2", "winner", "international_lower_semi");
      } else if (roundIndex === 1) {
        add("international_lower_semi", "winner", "international_lower_final");
      } else if (roundIndex === 2) {
        add("international_lower_final", "winner", "international_grand_final");
      }
    }
    return paths;
  }
  function animateBracketAdvancement(previousRows, nextSeason) {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || !nextSeason.activeRound) return false;
    const moves = [];
    const cards = [...elements.bracketContent.querySelectorAll(".match-card")];
    const paths = getBracketAdvancePaths(nextSeason);
    paths.forEach(({ stage, fromKey, outcome, toKey, region, group }) => {
      const sourceMatch = nextSeason.activeRound.matches.find((match) =>
        match.key === fromKey && (match.region || null) === region && (match.group || null) === group
      );
      const teamId = sourceMatch?.result?.[`${outcome}Id`];
      if (!teamId) return;
      const sourceCard = cards.find((card) =>
        card.dataset.stage === stage && card.dataset.matchKey === fromKey &&
        (card.dataset.region || null) === region && (card.dataset.group || null) === group
      );
      const targetCard = cards.find((card) =>
        card.dataset.stage === stage && card.dataset.matchKey === toKey &&
        (card.dataset.region || null) === region && (card.dataset.group || null) === group
      );
      const sourceRow = [...(sourceCard?.querySelectorAll(".match-compact-team") ?? [])]
        .find((row) => row.dataset.teamId === teamId);
      const targetRow = [...(targetCard?.querySelectorAll(".match-compact-team") ?? [])]
        .find((row) => row.dataset.teamId === teamId);
      if (!sourceRow || !targetRow) return;
      const sourceBounds = sourceRow.getBoundingClientRect();
      const targetBounds = targetRow.getBoundingClientRect();
      if (!sourceBounds.width || !targetBounds.width) return;
      const moving = document.createElement("span");
      moving.className = "bracket-team-flight";
      const logo = sourceRow.querySelector(".team-logo");
      const name = sourceRow.querySelector("strong");
      if (logo) moving.append(logo.cloneNode(true));
      if (name) moving.append(name.cloneNode(true));
      targetRow.classList.add("bracket-team-arriving");
      moves.push({ moving, sourceBounds, targetBounds, targetRow });
    });
    if (!moves.length && !previousRows.length) return false;
    previousRows.forEach(({ clone, bounds }) => {
      clone.classList.add("bracket-placeholder-fade");
      clone.style.left = `${bounds.left}px`;
      clone.style.top = `${bounds.top}px`;
      clone.style.width = `${bounds.width}px`;
      clone.style.height = `${bounds.height}px`;
      document.body.append(clone);
    });
    window.setTimeout(() => {
      previousRows.forEach(({ clone, bounds }) => {
        clone.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 2000, easing: "ease-in-out", fill: "forwards" })
          .finished.finally(() => clone.remove());
      });
      moves.forEach(({ moving, sourceBounds, targetBounds, targetRow }) => {
        moving.style.left = `${sourceBounds.left}px`;
        moving.style.top = `${sourceBounds.top}px`;
        moving.style.width = `${sourceBounds.width}px`;
        moving.style.height = `${sourceBounds.height}px`;
        document.body.append(moving);
        moving.animate([
          { transform: "translate(0, 0)", opacity: 1 },
          { transform: `translate(${targetBounds.left - sourceBounds.left}px, ${targetBounds.top - sourceBounds.top}px)`, opacity: 1 }
        ], { duration: 2000, easing: "cubic-bezier(.2,.72,.2,1)", fill: "forwards" })
          .finished.finally(() => {
            moving.remove();
            targetRow.classList.remove("bracket-team-arriving");
          });
      });
    }, 1000);
    return true;
  }
  function createBracketColumn(cards) {
    const column = document.createElement("div");
    column.className = "bracket-column";
    column.append(...cards);
    return column;
  }
  function createBracketOutcomeCard(label, teamName) {
    const card = document.createElement("article");
    card.className = "bracket-match";
    const heading = document.createElement("div");
    heading.className = "bracket-match-label";
    heading.textContent = label;
    const row = document.createElement("div");
    row.className = "bracket-team winner bracket-outcome-team";
    const teamDetails = season.teams.find((team) => team.name === teamName);
    if (teamDetails) row.append(createTeamLogo(teamDetails, "team-logo team-logo-small"));
    const name = document.createElement("span");
    name.textContent = teamName;
    row.append(name);
    card.append(heading, row);
    return card;
  }
  function createBracketLane(title, columns) {
    const lane = document.createElement("div");
    lane.className = title === "Upper Bracket"
      ? "bracket-lane upper-bracket-lane"
      : "bracket-lane lower-bracket-lane";
    const heading = document.createElement("div");
    heading.className = "bracket-lane-title";
    heading.textContent = title;
    const board = document.createElement("div");
    board.className = "bracket-board";
    board.append(...columns);
    lane.append(heading, board);
    return lane;
  }
  function createBracketSection(
    title,
    upperColumns,
    lowerColumns,
    feeds,
    destinationTitle,
    destinationRoutes,
    destinationCards
  ) {
    const section = document.createElement("section");
    section.className = "bracket-section";
    const heading = document.createElement("h3");
    heading.textContent = title;
    const lanes = document.createElement("div");
    lanes.className = "bracket-lanes";
    lanes.append(createBracketLane("Upper Bracket", upperColumns));
    if (feeds.length > 0) {
      const feedList = document.createElement("div");
      feedList.className = "bracket-feeds";
      feeds.forEach((text) => {
        const feed = document.createElement("div");
        feed.className = "bracket-feed";
        const arrow = document.createElement("span");
        arrow.textContent = "↓";
        const label = document.createElement("span");
        label.textContent = text;
        feed.append(arrow, label);
        feedList.append(feed);
      });
      lanes.append(feedList);
    }
    lanes.append(createBracketLane("Lower Bracket", lowerColumns));
    const destination = document.createElement("aside");
    destination.className = "bracket-destination";
    if (destinationTitle) {
      const destinationHeading = document.createElement("h4");
      destinationHeading.textContent = destinationTitle;
      destination.append(destinationHeading);
    }
    destinationRoutes.forEach((text) => {
      const route = document.createElement("div");
      route.className = "bracket-destination-route";
      const arrow = document.createElement("span");
      arrow.textContent = "→";
      const label = document.createElement("span");
      label.textContent = text;
      route.append(arrow, label);
      destination.append(route);
    });
    destination.append(...destinationCards);
    const layout = document.createElement("div");
    layout.className = "bracket-layout";
    if (destinationCards.some((card) => card.classList.contains("match-card"))) {
      layout.classList.add("bracket-layout-with-match-destination");
    }
    layout.append(lanes, destination);
    section.append(heading, layout);
    return section;
  }
  function regionalPlayoffBracket(region) {
    const bracket = season.regionalBrackets[region];
    if (!bracket) return null;
    const [seed1, seed2, seed3, seed4] = bracket.seeds;
    const stage = "regional_playoffs";
    const outcome = (key, result, fallback) =>
      getBracketOutcome(stage, key, result, region, null, fallback);
    const section = createBracketSection(
      `${region} Regional Playoffs · Double Elim`,
      [
        createBracketColumn([
          createBracketMatchCard({
            stage, key: "upper_semi_1", region, label: "Semi 1",
            teamAId: seed1, teamBId: seed4,
            teamAName: "Seed 1", teamBName: "Seed 4"
          }),
          createBracketMatchCard({
            stage, key: "upper_semi_2", region, label: "Semi 2",
            teamAId: seed2, teamBId: seed3,
            teamAName: "Seed 2", teamBName: "Seed 3"
          })
        ]),
        createBracketColumn([
          createBracketMatchCard({
            stage, key: "winners_final", region, label: "Winners Final",
            teamAName: outcome("upper_semi_1", "winner", "Winner of Semi 1"),
            teamBName: outcome("upper_semi_2", "winner", "Winner of Semi 2")
          })
        ])
      ],
      [
        createBracketColumn([
          createBracketMatchCard({
            stage, key: "losers_semi", region, label: "Losers Semi",
            teamAName: outcome("upper_semi_1", "loser", "Loser of Semi 1"),
            teamBName: outcome("upper_semi_2", "loser", "Loser of Semi 2")
          })
        ]),
        createBracketColumn([
          createBracketMatchCard({
            stage, key: "losers_final", region, label: "Losers Final",
            teamAName: outcome("winners_final", "loser", "Loser of Winners Final"),
            teamBName: outcome("losers_semi", "winner", "Winner of Losers Semi")
          })
        ])
      ],
      [],
      "",
      [],
      [
        createBracketMatchCard({
          stage, key: "regional_grand_final", region, label: "Grand Final",
          teamAName: outcome("winners_final", "winner", "Winner of Winners Final"),
          teamBName: outcome("losers_final", "winner", "Winner of Losers Final")
        })
      ]
    );
    section.classList.add("bracket-regional-playoffs");
    section.dataset.region = region;
    return section;
  }
  function regionalLcqBracket(region) {
    const bracket = season.lcqBrackets[region];
    if (!bracket) return null;
    const stage = "regional_lcq";
    const outcome = (key, result, fallback) =>
      getBracketOutcome(stage, key, result, region, null, fallback);
    const section = createBracketSection(
      `${region} Last Chance Qualifier`,
      [
        createBracketColumn([
          createBracketMatchCard({
            stage, key: "upper_final", region, label: "Upper Bracket Final",
            teamAId: bracket.thirdPlaceId, teamBId: bracket.fourthPlaceId
          })
        ])
      ],
      [
        createBracketColumn([
          createBracketMatchCard({
            stage, key: "lower_semi", region, label: "Lower Bracket Semi",
            teamAId: bracket.fifthPlaceId, teamBId: bracket.sixthPlaceId
          })
        ]),
        createBracketColumn([
          createBracketMatchCard({
            stage, key: "lower_final", region, label: "Lower Bracket Final",
            teamAName: outcome("upper_final", "loser", "Loser of Upper Final"),
            teamBName: outcome("lower_semi", "winner", "Winner of Lower Semi")
          })
        ])
      ],
      [],
      "International Qualifiers",
      [],
      [
        createBracketOutcomeCard(
          "Upper Final Qualifier",
          outcome("upper_final", "winner", "Winner of Upper Final")
        ),
        createBracketOutcomeCard(
          "Lower Final Qualifier",
          outcome("lower_final", "winner", "Winner of Lower Final")
        )
      ]
    );
    section.classList.add("bracket-regional-lcq");
    section.dataset.region = region;
    return section;
  }
  function internationalGroupBracket(groupName) {
    const groupTeamIds = season.internationalGroups[groupName];
    if (!groupTeamIds) return null;
    const stage = "international_groups";
    const firstSemiKey = `group_${groupName}_upper_semi_1`;
    const secondSemiKey = `group_${groupName}_upper_semi_2`;
    const upperFinalKey = `group_${groupName}_upper_final`;
    const lowerFinalKey = `group_${groupName}_lower_final`;
    const outcome = (key, result, fallback) =>
      getBracketOutcome(stage, key, result, null, groupName, fallback);
    const section = createBracketSection(
      `Group ${groupName}`,
      [
        createBracketColumn([
          createBracketMatchCard({
            stage, key: firstSemiKey, group: groupName, label: "Semi 1",
            teamAId: groupTeamIds[0], teamBId: groupTeamIds[3]
          }),
          createBracketMatchCard({
            stage, key: secondSemiKey, group: groupName, label: "Semi 2",
            teamAId: groupTeamIds[1], teamBId: groupTeamIds[2]
          })
        ]),
        createBracketColumn([
          createBracketMatchCard({
            stage, key: upperFinalKey, group: groupName, label: "Upper Final · 1st / 2nd",
            teamAName: outcome(firstSemiKey, "winner", "Winner of Semi 1"),
            teamBName: outcome(secondSemiKey, "winner", "Winner of Semi 2")
          })
        ])
      ],
      [
        createBracketColumn([
          createBracketMatchCard({
            stage, key: lowerFinalKey, group: groupName, label: "Lower Final · 3rd / 4th",
            teamAName: outcome(firstSemiKey, "loser", "Loser of Semi 1"),
            teamBName: outcome(secondSemiKey, "loser", "Loser of Semi 2")
          })
        ])
      ],
      [],
      "Group Placements",
      [],
      [
        createBracketOutcomeCard("1st Place", outcome(upperFinalKey, "winner", "Winner of Upper Final")),
        createBracketOutcomeCard("2nd Place", outcome(upperFinalKey, "loser", "Loser of Upper Final")),
        createBracketOutcomeCard("3rd Place", outcome(lowerFinalKey, "winner", "Winner of Lower Final")),
        createBracketOutcomeCard("4th Place", outcome(lowerFinalKey, "loser", "Loser of Lower Final"))
      ]
    );
    section.classList.add("bracket-international-group");
    section.dataset.group = groupName;
    return section;
  }
  function internationalChampionshipBracket() {
    const placements = season.internationalGroups?.placements;
    if (!placements?.A || !placements?.B) return null;
    const stage = "international_championship";
    const keys = {
      upper: "international_upper_final",
      quarter1: "international_lower_qf_1",
      quarter2: "international_lower_qf_2",
      semi: "international_lower_semi",
      lower: "international_lower_final",
      final: "international_grand_final"
    };
    const outcome = (key, result, fallback) =>
      getBracketOutcome(stage, key, result, null, null, fallback);
    const section = createBracketSection(
      "International Championship · 6-Team Bracket",
      [
        createBracketColumn([
          createBracketMatchCard({
            stage, key: keys.upper, label: "Upper Bracket Final",
            teamAId: placements.A.first, teamBId: placements.B.first
          })
        ])
      ],
      [
        createBracketColumn([
          createBracketMatchCard({
            stage, key: keys.quarter1, label: "Lower Quarterfinal 1",
            teamAId: placements.B.second, teamBId: placements.A.third
          }),
          createBracketMatchCard({
            stage, key: keys.quarter2, label: "Lower Quarterfinal 2",
            teamAId: placements.A.second, teamBId: placements.B.third
          })
        ]),
        createBracketColumn([
          createBracketMatchCard({
            stage, key: keys.semi, label: "Lower Bracket Semi",
            teamAName: outcome(keys.quarter1, "winner", "Winner of Lower Quarterfinal 1"),
            teamBName: outcome(keys.quarter2, "winner", "Winner of Lower Quarterfinal 2")
          })
        ]),
        createBracketColumn([
          createBracketMatchCard({
            stage, key: keys.lower, label: "Lower Bracket Final",
            teamAName: outcome(keys.upper, "loser", "Loser of Upper Final"),
            teamBName: outcome(keys.semi, "winner", "Winner of Lower Semi")
          })
        ])
      ],
      [],
      "Grand Final",
      [],
      [
        createBracketMatchCard({
          stage, key: keys.final, label: "Best-of-7 · No reset",
          teamAName: outcome(keys.upper, "winner", "Winner of Upper Final"),
          teamBName: outcome(keys.lower, "winner", "Winner of Lower Final")
        })
      ]
    );
    section.classList.add("bracket-international-championship");
    return section;
  }
  function renderBracket(nextSeason, { deferUpdate = false, animateAdvancement = false } = {}) {
    season = nextSeason;
    if (deferUpdate) return false;
    elements.bracketContent.classList.toggle(
      "regional-playoffs-grid",
      season.stage === "regional_playoffs" || season.stage === "regional_lcq"
    );
    elements.bracketContent.classList.toggle("international-groups-grid", season.stage === "international_groups");
    const userTeam = season.teams.find((team) => team.id === season.userTeamId);
    if (userTeam?.region) elements.bracketContent.dataset.userRegion = userTeam.region;
    else delete elements.bracketContent.dataset.userRegion;
    const userGroup = season.stage === "international_groups"
      ? ["A", "B"].find((group) => season.internationalGroups?.[group]?.includes(season.userTeamId))
      : null;
    if (userGroup) elements.bracketContent.dataset.userGroup = userGroup;
    else delete elements.bracketContent.dataset.userGroup;
    let sections = [];
    elements.bracketPanel.hidden = true;
    if (season.stage === "regional_playoffs") {
      sections = ["NA", "EU"].map(regionalPlayoffBracket);
    } else if (season.stage === "regional_lcq") {
      sections = ["NA", "EU"].map(regionalLcqBracket);
    } else if (season.stage === "international_groups") {
      sections = ["A", "B"].map(internationalGroupBracket);
    } else if (season.stage === "international_championship" || season.stage === "complete") {
      sections = [internationalChampionshipBracket()];
    }
    sections = sections.filter(Boolean);
    if (sections.length === 0) {
      return false;
    }
    const previousRows = [];
    if (animateAdvancement) {
      const oldCards = [...elements.bracketContent.querySelectorAll(".match-card")];
      sections.forEach((section) => section.querySelectorAll(".match-card").forEach((newCard) => {
        const oldCard = oldCards.find((candidate) => getCardKey(candidate) === getCardKey(newCard));
        if (!oldCard) return;
        const oldTeams = [...oldCard.querySelectorAll(".match-compact-team")];
        [...newCard.querySelectorAll(".match-compact-team")].forEach((newRow, index) => {
          const oldRow = oldTeams[index];
          if (!newRow.dataset.teamId || !oldRow || oldRow.dataset.teamId) return;
          const bounds = oldRow.getBoundingClientRect();
          if (!bounds.width) return;
          const clone = document.createElement("span");
          clone.textContent = oldRow.querySelector("strong")?.textContent ?? "";
          previousRows.push({ clone, bounds });
        });
      }));
      sections.forEach((section) => section.querySelectorAll(".match-card").forEach((card) => {
        const hasRoundResult = nextSeason.activeRound?.matches.some((match) =>
          match.key === card.dataset.matchKey && match.result
        );
        if (hasRoundResult) card.classList.add("bracket-scores-revealed");
      }));
    }
    elements.bracketContent.replaceChildren(...sections);
    elements.bracketPanel.hidden = false;
    bracketResizeObserver?.disconnect();
    bracketResizeObserver = new ResizeObserver(drawBracketConnections);
    bracketResizeObserver.observe(elements.bracketContent);
    drawBracketConnections();
    return animateAdvancement
      ? animateBracketAdvancement(previousRows, nextSeason)
      : false;
  }
  return renderBracket;
}
