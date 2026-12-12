/**
 * Occasional bot emote reactions to big table moments (wins, lost lives, 31s,
 * taunts). Shared so server rooms and offline practice react the same way.
 */

import type { GamePlayer, GameState } from "./game.js"
import type { EmoteEvent, EmoteId } from "./net.js"

/** Minimum gap between any two bot emotes at one table, so bots never spam. */
export const BOT_EMOTE_GAP_MS = 8000
/** Bots react after a short, human-feeling pause. */
export const BOT_EMOTE_DELAY_MS = { min: 700, max: 1600 }

type Random = () => number

/** Dedicated bot seats only; stand-ins for absent humans must never emote in their name. */
function isEmotingBot(player: GamePlayer | undefined): player is GamePlayer {
  return !!player?.isBot && player.id.startsWith("bot:")
}

function pick<T>(items: readonly T[], random: Random): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))]!
}

/** Roll `chance` for `seat`'s bot reacting with one of `emotes`. */
function maybe(game: GameState, seat: number, chance: number, emotes: readonly EmoteId[], random: Random): EmoteEvent | null {
  const player = game.players[seat]
  if (!isEmotingBot(player) || random() >= chance) return null
  return { playerId: player.id, emote: pick(emotes, random) }
}

/** A random still-playing bot (other than `exclude`) to taunt or congratulate. */
function bystander(game: GameState, exclude: readonly number[], random: Random): number | null {
  const seats = game.players.flatMap((p, i) => (isEmotingBot(p) && !p.out && !exclude.includes(i) ? [i] : []))
  return seats.length ? pick(seats, random) : null
}

/**
 * The reaction (if any) a bot has to the game's latest event. Most moments only
 * sometimes trigger one, so reactions stay occasional rather than constant.
 */
export function pickBotEmote(game: GameState, random: Random = Math.random): EmoteEvent | null {
  const event = game.lastEvent
  const result = game.result

  if (game.phase === "gameEnd") {
    const winner = game.winnerIdx
    if (winner === null) return null
    if (isEmotingBot(game.players[winner])) return maybe(game, winner, .9, ["gg", "laughing"], random)
    const losers = game.players.flatMap((p, i) => (i !== winner && isEmotingBot(p) ? [i] : []))
    return losers.length ? maybe(game, pick(losers, random), .5, ["gg"], random) : null
  }

  if (game.phase === "roundEnd" && result) {
    const knockedOut = result.eliminated.filter(i => isEmotingBot(game.players[i]))
    if (knockedOut.length) return maybe(game, pick(knockedOut, random), .75, ["crying"], random)
    if (event.type === "layDown" && isEmotingBot(game.players[event.seat]))
      return maybe(game, event.seat, .7, ["laughing"], random)
    const botLosers = result.losers.filter(i => isEmotingBot(game.players[i]))
    if (botLosers.length) return maybe(game, pick(botLosers, random), .4, ["angry", "crying"], random)
    if (!result.losers.length) return null
    // Only humans lost this round: someone gets a little laugh at their expense.
    const taunter = bystander(game, result.losers, random)
    return taunter === null ? null : maybe(game, taunter, .3, ["laughing"], random)
  }

  if (event.type === "knock" && isEmotingBot(game.players[event.seat]))
    return maybe(game, event.seat, .15, ["laughing"], random)
  return null
}

/**
 * Watches one table's game and sends at most one bot emote per event, never
 * sooner than {@link BOT_EMOTE_GAP_MS} after the previous one. `send` should
 * re-check that the bot and game are still around; it runs after a short delay.
 */
export class BotEmoter {
  private game: GameState | null = null
  private seq = -1
  private lastAt = -Infinity
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(
    private readonly send: (event: EmoteEvent, game: GameState) => void,
    private readonly random: Random = Math.random,
    private readonly now: () => number = Date.now,
  ) {}

  observe(game: GameState | null): void {
    if (!game) return this.dispose()
    if (game === this.game && game.seq === this.seq) return
    this.game = game
    this.seq = game.seq
    if (this.timer || this.now() - this.lastAt < BOT_EMOTE_GAP_MS) return
    const event = pickBotEmote(game, this.random)
    if (!event) return
    this.lastAt = this.now()
    const delay = BOT_EMOTE_DELAY_MS.min + this.random() * (BOT_EMOTE_DELAY_MS.max - BOT_EMOTE_DELAY_MS.min)
    this.timer = setTimeout(() => {
      this.timer = null
      this.send(event, game)
    }, delay)
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.game = null
    this.seq = -1
  }
}
