import { afterEach, describe, expect, it, vi } from "vitest"

import { BOT_EMOTE_DELAY_MS, BOT_EMOTE_GAP_MS, BotEmoter, pickBotEmote } from "../src/bot-emotes.js"
import { createGame, type GameState, type RoundResult } from "../src/game.js"

afterEach(() => { vi.useRealTimers() })

/** Seat 0 is a human, seat 1 a dedicated bot, seat 2 a stand-in (bot-controlled, human id). */
function table(): GameState {
  return createGame([
    { id: "human", name: "Alice", isBot: false },
    { id: "bot:1", name: "Bot 1", isBot: true, botLevel: "normal" },
    { id: "standin", name: "Bob", isBot: true, botLevel: "normal" },
  ])
}

function roundEnd(game: GameState, result: Partial<RoundResult>, event = game.lastEvent): GameState {
  game.phase = "roundEnd"
  game.lastEvent = event
  game.result = { reason: "showdown", scores: [], losers: [], eliminated: [], revived: [], ...result }
  game.seq++
  return game
}

const always = () => 0
const never = () => .999

describe("pickBotEmote", () => {
  it("lets a winning bot celebrate", () => {
    const game = table()
    game.phase = "gameEnd"
    game.winnerIdx = 1
    expect(pickBotEmote(game, always)).toEqual({ playerId: "bot:1", emote: "gg" })
  })

  it("only reacts some of the time", () => {
    expect(pickBotEmote(roundEnd(table(), { losers: [1] }), never)).toBeNull()
    expect(pickBotEmote(roundEnd(table(), { losers: [1] }), always)).toEqual({ playerId: "bot:1", emote: "angry" })
  })

  it("cries when knocked out, laughs at 31 and taunts a human who lost", () => {
    expect(pickBotEmote(roundEnd(table(), { losers: [1], eliminated: [1] }), always)?.emote).toBe("crying")
    expect(pickBotEmote(roundEnd(table(), { reason: "layDown", losers: [0] }, { type: "layDown", seat: 1 }), always))
      .toEqual({ playerId: "bot:1", emote: "laughing" })
    expect(pickBotEmote(roundEnd(table(), { losers: [0] }), always)).toEqual({ playerId: "bot:1", emote: "laughing" })
  })

  it("never emotes for a stand-in playing a human's seat", () => {
    expect(pickBotEmote(roundEnd(table(), { losers: [2], eliminated: [2] }), always)?.playerId).toBe("bot:1")
    const game = table()
    game.phase = "gameEnd"
    game.winnerIdx = 2
    expect(pickBotEmote(game, always)?.playerId).not.toBe("standin")
  })

  it("stays quiet on ordinary moves", () => {
    const game = table()
    game.lastEvent = { type: "keep", seat: 1 }
    expect(pickBotEmote(game, always)).toBeNull()
  })
})

describe("BotEmoter", () => {
  it("sends after a short delay, once per event, and spaces out reactions", () => {
    vi.useFakeTimers()
    const sent: string[] = []
    const emoter = new BotEmoter(event => sent.push(event.emote), always)
    const game = roundEnd(table(), { losers: [1] })

    emoter.observe(game)
    emoter.observe(game)
    expect(sent).toEqual([])
    vi.advanceTimersByTime(BOT_EMOTE_DELAY_MS.min)
    expect(sent).toEqual(["angry"])

    roundEnd(game, { losers: [1] })
    emoter.observe(game)
    vi.advanceTimersByTime(BOT_EMOTE_DELAY_MS.max)
    expect(sent).toHaveLength(1)

    vi.advanceTimersByTime(BOT_EMOTE_GAP_MS)
    roundEnd(game, { losers: [1] })
    emoter.observe(game)
    vi.advanceTimersByTime(BOT_EMOTE_DELAY_MS.max)
    expect(sent).toHaveLength(2)
  })

  it("drops a pending reaction when the game goes away", () => {
    vi.useFakeTimers()
    const send = vi.fn()
    const emoter = new BotEmoter(send, always)
    emoter.observe(roundEnd(table(), { losers: [1] }))
    emoter.observe(null)
    vi.advanceTimersByTime(BOT_EMOTE_DELAY_MS.max)
    expect(send).not.toHaveBeenCalled()
  })
})
