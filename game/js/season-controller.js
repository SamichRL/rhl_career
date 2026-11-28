import {
  advanceToNextUserMatch,
  continueSeason,
  createCareerSetup,
  createSeason,
  getDefaultTeams,
  getCurrentRound,
  getStandings,
  simulateCurrentStep,
  finishCurrentSection,
  getUserSectionStatus,
  completeSeasonEarly
} from "./season-engine.js";

export function createSeasonController({
  getSetup,
  getPlayers,
  setSeason,
  getSeason,
  reportError,
  setupScreen,
  seasonScreen,
  seasonView,
  weekDescription
}) {
  function launchSeason(setup, { toRegionals = false, toInternationalPlayoffs = false } = {}) {
    try {
      const season = createSeason(setup);
      if (toRegionals) {
        while (season.stage === "league_play" || season.stage === "league_tiebreak") {
          simulateCurrentStep(season, Math.random, { forceUserWins: true });
          continueSeason(season);
        }
      } else if (toInternationalPlayoffs) {
        while (season.stage !== "international_groups") {
          simulateCurrentStep(season, Math.random, { forceUserWins: true });
          continueSeason(season);
        }
      } else {
        advanceToNextUserMatch(season);
      }
      setSeason(season);
      setupScreen.hidden = true;
      seasonScreen.hidden = false;
      seasonView(season);
    } catch (error) {
      console.error(error);
      reportError(error);
    }
  }

  function startSeason() {
    const setup = getSetup();
    if (setup) launchSeason(setup);
  }

  function startPresetSeason({ toRegionals = false, toInternationalPlayoffs = false } = {}) {
    try {
      const players = getPlayers();
      if (players.length === 0) throw new Error("The player pool is still loading.");
      const playersByName = new Map(players.map((player) => [player.name.toLowerCase(), player]));
      const presetDraft = ["drky", "pacify", "pegs"].map((name) => playersByName.get(name));
      if (presetDraft.some((player) => !player)) {
        throw new Error("The temporary preset squad could not be found in the player pool.");
      }
      const teams = getDefaultTeams(players);
      const replacementTeam = teams[Math.floor(Math.random() * teams.length)];
      const setup = createCareerSetup(players, {
        teamId: replacementTeam.id,
        teamName: "Your Team",
        draft: presetDraft
      });
      launchSeason(setup, { toRegionals, toInternationalPlayoffs });
    } catch (error) {
      console.error(error);
      reportError(error);
    }
  }

  function isTournamentStage(stage) {
    return [
      "regional_playoffs",
      "regional_lcq",
      "international_groups",
      "international_championship"
    ].includes(stage);
  }

  function routeAfterSection(season, completedStage) {
    const userId = season.userTeamId;
    if (completedStage === "league_play" || completedStage === "league_tiebreak") {
      const region = season.teams.find((team) => team.id === userId)?.region;
      const standing = getStandings(season, region).findIndex((team) => team.id === userId);
      if (standing >= 4 && standing < 6) {
        finishCurrentSection(season);
        return;
      }
      if (standing >= 6) completeSeasonEarly(season);
      return;
    }
    if (completedStage === "regional_playoffs") {
      const region = season.teams.find((team) => team.id === userId)?.region;
      if (season.regionalBrackets[region]?.finalists.includes(userId)) {
        finishCurrentSection(season);
        return routeAfterSection(season, "regional_lcq");
      }
      if (!season.lcqBrackets[region] || !["thirdPlaceId", "fourthPlaceId", "fifthPlaceId", "sixthPlaceId"]
        .some((key) => season.lcqBrackets[region][key] === userId)) completeSeasonEarly(season);
      return;
    } else if (completedStage === "regional_lcq") {
      const region = season.teams.find((team) => team.id === userId)?.region;
      if (season.regionalBrackets[region]?.finalists.includes(userId)) return;
      if (season.lcqBrackets[season.teams.find((team) => team.id === userId)?.region]?.qualifiers.includes(userId)) return;
      completeSeasonEarly(season);
      return;
    } else if (completedStage === "international_groups") {
      const group = ["A", "B"].find((name) => season.internationalGroups?.[name]?.includes(userId));
      if (!group || season.internationalGroups.placements[group]?.fourth === userId) completeSeasonEarly(season);
      return;
    }
  }

  function advanceSeason() {
    const season = getSeason();
    if (!season) return;

    try {
      const round = getCurrentRound(season);
      if (round.resultsReady) {
        const completedStage = season.stage;
        const status = getUserSectionStatus(season);
        if (status === "eliminated" || status === "qualified") {
          finishCurrentSection(season);
          routeAfterSection(season, completedStage);
          seasonView(season, { updateStandings: false });
          return;
        }
        continueSeason(season);
        if (completedStage !== season.stage && ["regional_playoffs", "regional_lcq", "international_groups"].includes(completedStage)) {
          routeAfterSection(season, completedStage);
          seasonView(season, { updateStandings: false });
          return;
        }
        if (completedStage === "league_play" && season.stage === "regional_playoffs") {
          routeAfterSection(season, completedStage);
          seasonView(season, { updateStandings: false });
          return;
        }
        if (completedStage === "league_play" && season.stage === "league_tiebreak") {
          seasonView(season, { updateStandings: false });
          return;
        }
        if (completedStage === "league_tiebreak" && season.stage === "regional_playoffs") {
          routeAfterSection(season, completedStage);
          seasonView(season, { updateStandings: false });
          return;
        }
        if (isTournamentStage(season.stage)) {
          if (!getCurrentRound(season)) {
            seasonView(season, { updateStandings: false });
            return;
          }
        } else {
          const nextMatch = advanceToNextUserMatch(season);
          if (!nextMatch.round || season.stage === "complete") {
            seasonView(season, { updateStandings: false });
            return;
          }
        }
      }
      simulateCurrentStep(season);
      seasonView(season, {
        updateStandings: false,
        updateStandingsAfterAnimation: true
      });
    } catch (error) {
      console.error(error);
      weekDescription.textContent = error.message;
      weekDescription.hidden = false;
      weekDescription.classList.add("error");
    }
  }

  return { startSeason, startPresetSeason, advanceSeason };
}
