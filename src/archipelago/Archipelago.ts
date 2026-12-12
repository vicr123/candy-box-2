import {
    Client,
    clientStatuses,
    Item,
    itemsHandlingFlags,
    LoginError,
    MessageNode,
    TextualMessageNode
} from "archipelago.js";
import EventEmitter from "eventemitter3";
import {QuestLog} from "../main/QuestLog";
import {QuestLogMessage} from "../main/QuestLogMessage";
import {
    ArchipelagoItem,
    ArchipelagoItemBaseId,
    ArchipelagoLocation,
    ArchipelagoLocationRegion, ResolvableArchipelagoLocation, resolveLocation
} from "./ArchipelagoLocation";
import {san, sanitiseText} from "../utils";
import {ArchipelagoNotification} from "./ArchipelagoNotificationTray";
import {Database} from "../main/Database";
import {energyLinkStorageName} from "./ArchipelagoEnergyLink";
import {GiftManager} from "./gifting/GiftManager";
import {Saving} from "../main/Saving";
import {GiftTraitType} from "./gifting/GiftTrait";
import { Gift } from "./gifting/Gift";
import {Game} from "../main/Game";
import {ArchipelagoSaving} from "./ArchipelagoSaving";
import {i18n} from "../i18n";
import {loadGameItemText} from "../item-text/ItemText";

declare const __LAST_TAG: string;
declare const __COMMITS_SINCE_LAST_TAG: string;

type ConnectionStatus = {status: "disconnected" | "connecting" | "connected"} | {
    status: "datapackage",
    currentGame: string,
    current: number,
    total: number
};
type ArchipelagoEventTypes = "connectionStatusChanged" | "apLogUpdated" | "itemToBeProcessed" | "connectionErrorStringChanged" | "apCountdownChanged" | "expectedClientVersionChanged" | "apPageChanged" | "energyLinkUpdated" | "saveDataUpdated" | "trackerOpenChanged" | "selfGoaledChanged" | "deathLinkEnabledChanged" | "energyLinkEnabledChanged" | "textClientOpenChanged" | "messageHistoryChanged" | "resumeOpenChanged" | "resumeItemsChanged";
export type ArchipelagoPlacePage = "backupRestore" | "connection" | "chat" | "hint" | "tracker" | "startInterstitial" | "reconfig";
type KnownPrefixedDataStorageKey = "deathLinkEnabled" | "energyLinkEnabled";

export type ArchipelagoEntrance = "THE_CELLAR" | "THE_DESERT" | "THE_BRIDGE" | "THE_OCTOPUS_KING" |
    "THE_NAKED_MONKEY_WIZARD" | "THE_FOREST" | "THE_CASTLE_ENTRANCE" | "THE_GIANT_NOUGAT_MONSTER" | "THE_CASTLE_EGG_ROOM" |
    "HELL" | "THE_DEVELOPER" | "THE_TEAPOT" | "THE_HOLE" | "THE_XINOPHERYDON" |
    "THE_LEDGE_ROOM" | "THE_CASTLE_TRAP_ROOM" | "THE_SEA" | "THE_X_POTION" |
    "VILLAGE_SHOP" | "VILLAGE_MINIGAME" | "VILLAGE_FORGE" | "VILLAGE_FURNISHED_HOUSE" | "VILLAGE_QUEST_HOUSE" |
    "SQUIRREL_TREE" | "LONELY_HOUSE" | "DIG_SPOT" | "DESERT_FORTRESS" | "POGO_STICK_SPOT" | "SORCERESS_HUT" | "WISHING_WELL" |
    "CAVE" | "PIER" | "LIGHTHOUSE" | "HOLE" | "CASTLE" | "CASTLE_BAKEHOUSE" | "CASTLE_DARK_ROOM" | "DRAGON" | "TOWER" | "LOLLIPOP_FARM";

type EntrancePairing = [ArchipelagoEntrance, ArchipelagoEntrance];

export const lollipopCalorieExchangeRate = 47.3;
export const candyCalorieExchangeRate = 57.8;

let interruptionElement: HTMLPreElement | undefined;
let terminalInterrupt = false;

export type GoalConditions = "PLAY_STONES" | "DIE_TO_CASTLE_TRAP_ROOM" | "SWIM_3000_METERS";

interface ArchipelagoSlotData {
    uuid: string;
    entranceInformation: EntrancePairing[];
    deathLink: number;
    energyLink: number;
    gifting: number;
    expectedClientVersion: string;
    multiX: number;
    enableComputer: number;
    scouting: number;
    multipliers: {
        candies: number;
        candyDrops: number;
        lollipops: number;
    };
    prices: {
        candyMerchantHat: number;
        sorceressHat: number;
    };
    health: {
        teapot: number;
    }
    defaults: {
        weapon: number;
        grimoires: number;
    }
    goalConditions: GoalConditions[]
}

export function createObservable<T>(initialValue: T, eventEmitter: EventEmitter<ArchipelagoEventTypes>, event: ArchipelagoEventTypes) {
    let observable = {
        current: initialValue,
        event: event
    };

    return new Proxy(observable, {
        get(target: { current: T, event: ArchipelagoEventTypes }, prop: string | symbol, receiver: any): any {
            if (prop == "event") {
                return target.event;
            }
            return target.current;
        },
        set(target: { current: T, event: ArchipelagoEventTypes }, prop: string | symbol, newValue: any, receiver: any): boolean {
            if (prop == "event") {
                throw new Error();
            }

            queueMicrotask(() => eventEmitter.emit(event, newValue))
            target.current = newValue;
            return true;
        }
    })
}

function extractLoginArgument(type: "apUrl" | "apSlot" | "password") {
    const url = new URL(window.location.href);
    switch (type) {
        case "apUrl":
            if (url.searchParams.has("hostport")) {
                return url.searchParams.get("hostport");
            } else {
                return localStorage.getItem("apUrl") ?? "";
            }
        case "apSlot":
            if (url.searchParams.has("name")) {
                return url.searchParams.get("name");
            } else {
                return localStorage.getItem("apSlot") ?? "";
            }
        case "password":
            if (url.searchParams.has("password")) {
                return url.searchParams.get("password");
            } else {
                return "";
            }
    }
}

export interface MessageEntry {
    nodes: MessageNode[],
    grouping?: "begin" | "middle" | "end"
}

export namespace Archipelago {
    export let apLink = extractLoginArgument("apUrl");
    export let apSlot = extractLoginArgument("apSlot");
    export let apPassword = extractLoginArgument("password");
    export let localSaveSlot = "";
    export let slotData: ArchipelagoSlotData;

    export const client = new Client();
    export const giftManager = new GiftManager(client);
    export const events = new EventEmitter<ArchipelagoEventTypes>();
    export const apLog = new QuestLog(30, false);
    export const apCountdown = createObservable(0, events, "apCountdownChanged");
    export const goaled = createObservable(false, events, "selfGoaledChanged");
    export const messageHistory: MessageEntry[] = [];

    export const connectionStatus = createObservable<ConnectionStatus>({status:"disconnected"}, events, "connectionStatusChanged");
    export const connectionError = createObservable<string>("", events, "connectionErrorStringChanged");
    export const expectedClientVersion = createObservable("", events, "expectedClientVersionChanged");

    export const trackerOpen = createObservable(false, events, "trackerOpenChanged");
    export const textClientOpen = createObservable(false, events, "textClientOpenChanged");
    export const resumeOpen = createObservable(false, events, "resumeOpenChanged");

    export const resumeItems = createObservable<Item[]>([], events, "resumeItemsChanged");

    export let apPage = createObservable<ArchipelagoPlacePage>("connection", events, "apPageChanged");

    export const deathLinkEnabled = createObservable(false, events, "deathLinkEnabledChanged");
    export const energyLinkEnabled = createObservable(false, events, "energyLinkEnabledChanged");

    export let equivalence: string[][] = [];

    export async function connect() {
        connectionError.current = "";
        try {
            connectionStatus.current = {status: "connecting"};
            client.options.autoFetchDataPackage = false;
            // @ts-expect-error Slot data type is correct here
            slotData = await client.login<ArchipelagoSlotData>(apLink, apSlot, "Candy Box 2", {
                password: apPassword,
                items: itemsHandlingFlags.all
            });

            const search = window.location.search;
            const searchParams = new URLSearchParams(search);

            if (import.meta.env.PROD && searchParams.get("force_wrong_version") != "1") {
                // Determine if the client version is acceptable
                const expectedVersion = `${__LAST_TAG}${__COMMITS_SINCE_LAST_TAG != "0" ? "+" : ""}`;

                // Find equivalence versions
                const equivalence = Archipelago.equivalence.find(e => e.includes(expectedVersion)) ?? [expectedVersion];

                if (slotData.expectedClientVersion && !equivalence.includes(slotData.expectedClientVersion)) {
                    client.socket.disconnect();
                    const newVersion = slotData.expectedClientVersion;
                    const newEquivalence = Archipelago.equivalence.find(e => e.includes(newVersion)) ?? [newVersion];
                    const redirectVersion = newEquivalence[newEquivalence.length - 1];

                    if (searchParams.get("do_not_redirect") == "1") {
                        connectionError.current = "apConnectErrorVersion";
                        expectedClientVersion.current = redirectVersion;
                        connectionStatus.current = {status: "disconnected"};
                        return false;
                    } else {
                        connectionError.current = "apConnectErrorVersionRedirect";

                        const redirectSearchParams = new URLSearchParams();
                        redirectSearchParams.set("hostport", apLink);
                        redirectSearchParams.set("name", apSlot);
                        if (apPassword) {
                            redirectSearchParams.set("password", apPassword);
                        }
                        redirectSearchParams.set("go", "LS");
                        redirectSearchParams.set("do_not_redirect", "1");

                        window.location.assign(`/${redirectVersion}?${redirectSearchParams}`);

                        await new Promise(() => {});
                        return false;
                    }
                }
            }

            localSaveSlot = slotData.uuid;

            // These can run in parallel
            await Promise.all([
                (async () => {
                    const games = Object.values(client.players.slots).map(slot => slot.game);
                    for (const [game, i] of games.map((game, i) => [game, i] as const)) {
                        console.log(`Getting datapackage for ${game} (${i} / ${games.length})`)
                        connectionStatus.current = {
                            status: "datapackage",
                            current: i,
                            currentGame: game,
                            total: games.length,
                        };
                        await client.package.fetchPackage([game]);
                    }
                    connectionStatus.current = {
                        status: "connecting",
                    };
                })(),
                (async () => {
                    for (const game of client.room.games) {
                        await loadGameItemText(game);
                    }
                })()
            ])

            await client.storage.fetch(calculatedPrefixedDataStorageKey("deathLinkEnabled"), true);
            await client.storage.fetch(calculatedPrefixedDataStorageKey("energyLinkEnabled"), true);
            recalculateDeathLink();
            recalculateEnergyLink();
            await client.storage.notify([calculatedPrefixedDataStorageKey("deathLinkEnabled")], recalculateDeathLink);
            await client.storage.notify([calculatedPrefixedDataStorageKey("energyLinkEnabled")], recalculateEnergyLink);
            await client.storage.notify([energyLinkStorageName()], (key, value, oldValue) => {
                if (key == energyLinkStorageName()) {
                    events.emit("energyLinkUpdated");
                }
            });
            await updateTags();

            await client.storage.notify([ArchipelagoSaving.saveStorageKey()], (key, value, oldValue) => {
                if (key == ArchipelagoSaving.saveStorageKey()) {
                    events.emit("saveDataUpdated");
                }
            });

            client.socket.on("disconnected", () => {
                connectionStatus.current = {status:"disconnected"};
                interruptGame(true);
            })

            Archipelago.goaled.current = await client.players.self.fetchStatus() == clientStatuses.goal;

            return true;
        } catch (e) {
            connectionStatus.current = {status:"disconnected"};

            if (e instanceof LoginError) {
                const loginError = e as LoginError;
                switch (loginError.errors[0]) {
                    case "InvalidSlot":
                        connectionError.current = "apConnectErrorSlot";
                        break;
                    case "InvalidGame":
                        connectionError.current = "apConnectErrorGame";
                        break;
                    case "IncompatibleVersion":
                        connectionError.current = "apConnectErrorVersion";
                        break;
                    case "InvalidPassword":
                        connectionError.current = "apConnectErrorPassword";
                        break;
                    case "InvalidItemsHandling":
                    default:
                        connectionError.current = "apConnectError";
                        break;
                }
            } else {
                connectionError.current = "apConnectError";
            }
            console.log(e);
            return false;
        }
    }

    export function calculatedPrefixedDataStorageKey(key: KnownPrefixedDataStorageKey) {
        return `Slot:${Archipelago.client.players.self.team}:${Archipelago.client.players.self.slot}:${key}`
    }

    function recalculateDeathLink() {
        const storageEnabled = Archipelago.client.storage.store[calculatedPrefixedDataStorageKey("deathLinkEnabled")];
        if (typeof storageEnabled == "boolean") {
            deathLinkEnabled.current = storageEnabled
        } else {
            // No change, pull from YAML
            deathLinkEnabled.current = !!slotData.deathLink;
        }
        updateTags();
    }

    function recalculateEnergyLink() {
        const storageEnabled = Archipelago.client.storage.store[calculatedPrefixedDataStorageKey("energyLinkEnabled")];
        if (typeof storageEnabled == "boolean") {
            energyLinkEnabled.current = storageEnabled
        } else {
            // No change, pull from YAML
            energyLinkEnabled.current = !!slotData.energyLink;
        }
        updateTags();
    }

    export async function updateTags() {
        const tags = [];
        if (deathLinkEnabled.current) {
            tags.push("DeathLink")
        }
        if (energyLinkEnabled.current) {
            tags.push("EnergyLink")
        }
        if (slotData.gifting) {
            await giftManager.openGiftBox(false, [...new Set(sendableItems.flatMap(x => x.traits))]);
            // Process any gifts we might have received while we were offline
            await Archipelago.giftManager.fetchGifts();
            for (const gift of Archipelago.giftManager.gifts()) {
                await receiveGift(gift);
            }
        }
        client.updateTags(tags)
    }

    export function finaliseConnection() {
        connectionStatus.current = {status:"connected"};
        apPage.current = "chat";
    }

    export function sendMessage(message) {
        client.messages.say(message);
    }

    export function hasLocation(location: ResolvableArchipelagoLocation) {
        return client.room.allLocations.includes(resolveLocation(location));
    }

    export function isChecked(location: ResolvableArchipelagoLocation) {
        return client.room.checkedLocations.includes(resolveLocation(location));
    }

    export function itemCount(item: keyof typeof ArchipelagoItem) {
        return client.items.received.filter(x => x.id == ArchipelagoItem[item] + ArchipelagoItemBaseId).length;
    }

    export function check(location: ResolvableArchipelagoLocation) {
        client.check(resolveLocation(location));
    }

    export async function scoutLocations(locations: (keyof typeof ArchipelagoLocation)[], shouldHint: boolean) {
        if (connectionStatus.current.status != "connected") {
            return new ScoutResults([]);
        }

        const scoutIds: number[] = [];
        for (const location of locations) {
            scoutIds.push(ArchipelagoLocation[location]);
        }

        return new ScoutResults(await client.scout(scoutIds, shouldHint && slotData.scouting ? 2 : 0));
    }

    export async function scoutRoom(item: (keyof typeof ArchipelagoLocationRegion)[], shouldHint: boolean) {
        if (connectionStatus.current.status != "connected") {
            return new ScoutResults([]);
        }

        const scoutIds: number[] = [];
        for (const room of item) {
            for (let i = ArchipelagoLocationRegion[room]; Object.values(ArchipelagoLocation).includes(i) || i == 0; i++) {
                if (i == 0) continue;
                scoutIds.push(i);
            }
        }

        return new ScoutResults(await client.scout(scoutIds, shouldHint && slotData.scouting ? 2 : 0));
    }

    export function findExit(entrance: ArchipelagoEntrance) {
        return slotData.entranceInformation.find(([transitionEntrance]) => transitionEntrance == entrance)?.[1] ?? entrance;
    }

    export function findEntrance(exit: ArchipelagoEntrance) {
        return slotData.entranceInformation.find(([, transitionExit]) => transitionExit == exit)?.[0] ?? exit;
    }

    function interruptGame(isDisconnection: boolean) {
        const container = document.createElement("pre");
        container.style.position = "fixed";
        container.style.top = "0";
        container.style.bottom = "0";
        container.style.left = "0";
        container.style.right = "0";
        container.style.background = "rgba(0, 0, 0, 0.8)"
        container.style.color = "white";
        container.style.display = "flex";
        container.style.alignItems = "center";
        container.style.justifyContent = "center";
        container.style.flexDirection = "column";
        container.style.zIndex = "100";
        container.style.margin = "0";

        if (terminalInterrupt) {
            return container;
        }
        if (interruptionElement) {
            interruptionElement.remove();
        }

        if (isDisconnection) {
            const errorMessage = document.createElement("span");
            errorMessage.innerText = Database.getText("apLostConnection");
            errorMessage.style.position = "static";
            container.appendChild(errorMessage)

            const lostConnectionTranslated = Database.getTranslatedText("apLostConnection");
            if (lostConnectionTranslated) {
                const errorMessageTranslated = document.createElement("i");
                errorMessageTranslated.innerText = lostConnectionTranslated
                errorMessageTranslated.style.position = "static";
                container.appendChild(errorMessageTranslated);
            }

            const spacing = document.createElement("span");
            spacing.innerText = " ";
            spacing.style.position = "static";
            container.appendChild(spacing)

            const button = document.createElement("span");
            button.classList.add("asciiRealButton");
            button.innerText = Database.getText("apReloadTryAgain")
            button.style.color = "var(--foreground-color)"
            button.style.position = "static";
            button.onclick = () => window.location.reload()
            container.appendChild(button);

            const reloadTryAgainTranslated = Database.getTranslatedText("apReloadTryAgain");
            if (reloadTryAgainTranslated) {
                const errorMessageTranslated = document.createElement("i");
                errorMessageTranslated.innerText = reloadTryAgainTranslated
                errorMessageTranslated.style.position = "static";
                container.appendChild(errorMessageTranslated);
            }

            document.body.style.pointerEvents = "initial";

            terminalInterrupt = true;
        } else {
            const errorMessage = document.createElement("span");
            errorMessage.innerText = Database.getText("apWaitingForArchipelago");
            errorMessage.style.position = "static";
            container.appendChild(errorMessage)

            const errorMessageTranslatedString = Database.getTranslatedText("apWaitingForArchipelago");
            if (errorMessageTranslatedString) {
                const errorMessageTranslated = document.createElement("i");
                errorMessageTranslated.innerText = errorMessageTranslatedString
                errorMessageTranslated.style.position = "static";
                container.appendChild(errorMessageTranslated);
            }

            interruptionElement = container;
        }

        document.body.appendChild(container);

        return container;
    }

    export function interruptAfterTimeout<T>(operation: Promise<T>) {
        return new Promise<T>((res, rej) => {
            const finishInterrupt = () => {
                document.body.style.pointerEvents = "initial";
                operation.then(res).catch(rej);
            }

            document.body.style.pointerEvents = "none";

            let interrupt: HTMLPreElement | undefined;
            let shouldRemoveInterrupt = false;
            let operationDone = false;

            const timeout = setTimeout(() => {
                interrupt = interruptGame(false);
                setTimeout(() => {
                    shouldRemoveInterrupt = true;
                    if (operationDone) {
                        interrupt.remove();
                        finishInterrupt();
                    }
                }, 1000);
            }, 1000);

            operation.finally(() => {
                clearTimeout(timeout);
                operationDone = true;
                if (!interrupt || shouldRemoveInterrupt) {
                    interrupt?.remove();
                    finishInterrupt();
                }
            })
        })
    }

    export async function receiveGift(gift: Gift) {
        if (!findCompatibleSendableItem(gift.traits.map(x => x.trait))) {
            // We don't understand this gift so refund it immediately
            if (gift.isRefund) {
                // Huh, this is a refund. We don't know what to do with this so just discard it
                await Archipelago.giftManager.claimGift(gift);
            } else {
                await Archipelago.giftManager.refundGift(gift);
            }
        }
    }

    function visitedRoomStorageKey() {
        return `CandyBox2VisitedRoom:${Archipelago.client.players.self.team}:${Archipelago.client.players.self.slot}`;
    }

    export function markVisitedRoom(room: ArchipelagoEntrance) {
        void client.storage.prepare(visitedRoomStorageKey(), [])
            .add([room])
            .commit(false);
    }

    export async function isRoomVisited(room: ArchipelagoEntrance) {
        if (Archipelago.connectionStatus.current.status != "connected") {
            return false;
        }

        const visitedRooms = await client.storage.fetch(visitedRoomStorageKey()) as ArchipelagoEntrance[];
        return visitedRooms.includes(room);
    }

    export function isGrimoireOption(type: "GRIMOIRE" | "SPELL", progressive?: boolean | undefined) {
        if (type == "GRIMOIRE") {
            if (progressive == true) {
                return Archipelago.slotData.defaults.grimoires == 1;
            } else if (progressive == false) {
                return Archipelago.slotData.defaults.grimoires == 0;
            } else {
                return Archipelago.slotData.defaults.grimoires == 0 || Archipelago.slotData.defaults.grimoires == 1;
            }
        } else {
            if (progressive == true) {
                return Archipelago.slotData.defaults.grimoires == 3;
            } else if (progressive == false) {
                return Archipelago.slotData.defaults.grimoires == 2;
            } else {
                return Archipelago.slotData.defaults.grimoires == 2 || Archipelago.slotData.defaults.grimoires == 3;
            }
        }
    }
}

export const sendableItems = [
    {
        id: "health",
        amount: () => Saving.loadNumber("questPlayerSpellHealthPotionQuantity"),
        send: (amount) => Saving.saveNumber("questPlayerSpellHealthPotionQuantity", Saving.loadNumber("questPlayerSpellHealthPotionQuantity") - amount),
        receive: (amount) => {
            Saving.saveBool("questPlayerSpellHealthPotionHasSpell", true);
            Saving.saveNumber("questPlayerSpellHealthPotionQuantity", Saving.loadNumber("questPlayerSpellHealthPotionQuantity") + amount);
        },
        name: "Health Potion",
        traits: ["Consumable", "Drink", "Potion", "Heal"],
        giftedAmount: (gift) => gift.amount
    },
    {
        id: "turtle",
        amount: () => Saving.loadNumber("questPlayerSpellTurtlePotionQuantity"),
        send: (amount) => Saving.saveNumber("questPlayerSpellTurtlePotionQuantity", Saving.loadNumber("questPlayerSpellTurtlePotionQuantity") - amount),
        receive: (amount) => {
            Saving.saveBool("questPlayerSpellTurtlePotionHasSpell", true);
            Saving.saveNumber("questPlayerSpellTurtlePotionQuantity", Saving.loadNumber("questPlayerSpellTurtlePotionQuantity") + amount);
        },
        name: "Turtle Potion",
        traits: ["Consumable", "Drink", "Potion", "Slowness", "Armor"],
        giftedAmount: (gift) => gift.amount
    },
    {
        id: "berserk",
        amount: () => Saving.loadNumber("questPlayerSpellBerserkPotionQuantity"),
        send: (amount) => Saving.saveNumber("questPlayerSpellBerserkPotionQuantity", Saving.loadNumber("questPlayerSpellBerserkPotionQuantity") - amount),
        receive: (amount) => {
            Saving.saveBool("questPlayerSpellBerserkPotionHasSpell", true);
            Saving.saveNumber("questPlayerSpellBerserkPotionQuantity", Saving.loadNumber("questPlayerSpellBerserkPotionQuantity") + amount);
        },
        name: "Berserk Potion",
        traits: ["Consumable", "Drink", "Potion", "Damage", "Buff"],
        giftedAmount: (gift) => gift.amount
    },
    {
        id: "cloning",
        amount: () => Saving.loadNumber("questPlayerSpellCloningPotionQuantity"),
        send: (amount) => Saving.saveNumber("questPlayerSpellCloningPotionQuantity", Saving.loadNumber("questPlayerSpellCloningPotionQuantity") - amount),
        receive: (amount) => {
            Saving.saveBool("questPlayerSpellCloningPotionHasSpell", true);
            Saving.saveNumber("questPlayerSpellCloningPotionQuantity", Saving.loadNumber("questPlayerSpellCloningPotionQuantity") + amount);
        },
        name: "Cloning Potion",
        traits: ["Consumable", "Drink", "Potion", "Copy"],
        giftedAmount: (gift) => gift.amount
    },
    {
        id: "p-potion",
        amount: () => Saving.loadNumber("questPlayerSpellPPotionQuantity"),
        send: (amount) => Saving.saveNumber("questPlayerSpellPPotionQuantity", Saving.loadNumber("questPlayerSpellPPotionQuantity") - amount),
        receive: (amount) => {
            Saving.saveBool("questPlayerSpellPPotionHasSpell", true);
            Saving.saveNumber("questPlayerSpellPPotionQuantity", Saving.loadNumber("questPlayerSpellPPotionQuantity") + amount);
        },
        name: "P Potion",
        traits: ["Consumable", "Drink", "Potion", "Random"],
        giftedAmount: (gift) => gift.amount
    },
    {
        id: "x-potion",
        amount: () => Saving.loadNumber("questPlayerSpellXPotionQuantity"),
        send: (amount) => Saving.saveNumber("questPlayerSpellXPotionQuantity", Saving.loadNumber("questPlayerSpellXPotionQuantity") - amount),
        receive: (amount) => {
            Saving.saveBool("questPlayerSpellXPotionHasSpell", true);
            Saving.saveNumber("questPlayerSpellXPotionQuantity", Saving.loadNumber("questPlayerSpellXPotionQuantity") + amount);
        },
        name: "X Potion",
        traits: ["Consumable", "Drink", "Potion", "Teleport", "Quest"],
        giftedAmount: (gift) => gift.amount
    },
    {
        id: "extra-hp",
        amount: () => undefined,
        send: () => void 0,
        receive: (amount, game) => {
            Saving.saveNumber("gameGiftHealth", Saving.loadNumber("gameGiftHealth") + amount);
            game.getPlayer().reCalcMaxHp();
        },
        name: "Extra HP",
        traits: ["Life"],
        giftedAmount: (gift) => Math.floor(gift.amount * (gift.traits.find(x => x.trait == "Life")?.quality ?? 1))
    }
] satisfies {
    id: string,
    amount: () => number | undefined,
    send: (amount: number) => void,
    receive: (amount: number, game: Game) => void,
    name: string,
    traits: GiftTraitType[],
    giftedAmount: (gift: Gift) => number
}[]

export function findCompatibleSendableItem(traits: GiftTraitType[]) {
    const items = sendableItems.map(item => {
        return {
            item: item,
            common: item.traits.filter(x => traits.includes(x)),
            missing: item.traits.filter(x => !traits.includes(x)),
            surplus: traits.filter(x => !item.traits.includes(x)),
        }
    })
    // First look for an item that has exactly the traits required
    const perfectMatch = items.find(x => x.missing.length == 0 && x.surplus.length == 0);
    if (perfectMatch) {
        return perfectMatch.item;
    }

    let maxSurplus = items.filter(item => item.missing.length == 0).reduce((acc, item )=> Math.max(acc, item.surplus.length), 0);
    const surplusOnly = items.filter(item => item.missing.length == 0).flatMap(item => Array(maxSurplus + 1 - item.surplus.length).map(() => item))

    if (surplusOnly.length > 0)
        return surplusOnly[Math.floor(Math.random()*surplusOnly.length)].item

    let maxDistance = items.reduce((acc, item ) => Math.max(acc, item.missing.length + item.surplus.length), 0)
    const weightedItems = items
        .flatMap(item =>
            Array(maxDistance + 1 - (item.missing.length + item.surplus.length)).map(() => item)
        )
        .filter(x => (x.missing.length + x.surplus.length) <= (traits.length * 1.5))

    if (weightedItems.length > 0)
        return weightedItems[Math.floor(Math.random()*weightedItems.length)].item

    return null;
}

export class ScoutResults {
    private items: Item[];

    constructor(items: Item[]) {
        this.items = items;
    }

    findItem(location: keyof typeof ArchipelagoLocation) {
        return this.items.find(x => x.locationId == ArchipelagoLocation[location]);
    }
}

Archipelago.client.messages.on("message", (content, nodes) => {
    console.log(content);

    Archipelago.messageHistory.push({nodes: nodes});
    Archipelago.events.emit("messageHistoryChanged");
});
Archipelago.client.messages.on("chat", (message, player) => {
    for (const line of message.split("\n")) {
        if (player.name == Archipelago.client.name) {
            Archipelago.apLog.addMessage(new QuestLogMessage("", sanitiseText(line)));
        } else {
            Archipelago.apLog.addMessage(new QuestLogMessage(san`${player.alias}: ${line}`));
        }
    }
    Archipelago.events.emit("apLogUpdated");
})
Archipelago.client.messages.on("serverChat", (message) => {
    for (const line of message.split("\n")) {
        Archipelago.apLog.addMessage(new QuestLogMessage(sanitiseText(line)));
    }
    Archipelago.events.emit("apLogUpdated");
})
Archipelago.client.messages.on("tutorial", (message) => {
    for (const line of message.split("\n")) {
        Archipelago.apLog.addMessage(new QuestLogMessage(sanitiseText(line)));
    }
    Archipelago.events.emit("apLogUpdated");
})
Archipelago.client.messages.on("userCommand", (message) => {
    for (const line of message.split("\n")) {
        Archipelago.apLog.addMessage(new QuestLogMessage(sanitiseText(line)));
    }
    Archipelago.events.emit("apLogUpdated");
})
Archipelago.client.messages.on("adminCommand", (message) => {
    for (const line of message.split("\n")) {
        Archipelago.apLog.addMessage(new QuestLogMessage(sanitiseText(line)));
    }
    Archipelago.events.emit("apLogUpdated");
})
Archipelago.client.messages.on("goaled", (message) => {
    for (const line of message.split("\n")) {
        Archipelago.apLog.addMessage(new QuestLogMessage(sanitiseText(line)));
    }
    Archipelago.events.emit("apLogUpdated");
})
Archipelago.client.messages.on("itemSent", (_, item) => {
    Archipelago.apLog.addMessage(new QuestLogMessage(san`${item.sender.alias} sent ${item.name} to ${item.receiver.alias} (found at ${item.locationName})`));
})
Archipelago.client.messages.on("itemHinted", (_, item, found) => {
    const hint = Archipelago.client.items.hints.find(hint => hint.item.id == item.id && hint.item.receiver.team == item.receiver.team && hint.item.receiver.slot == item.receiver.slot);
    if (hint?.entrance && hint.entrance != "Vanilla") {
        Archipelago.apLog.addMessage(new QuestLogMessage(san`${item.name} is at ${item.sender.alias}'s ${item.locationName} (${hint.entrance})${found ? " (found)" : ""}`));
    } else {
        Archipelago.apLog.addMessage(new QuestLogMessage(san`${item.name} is at ${item.sender.alias}'s ${item.locationName}${found ? " (found)" : ""}`));
    }
    Archipelago.events.emit("apLogUpdated");
})
Archipelago.client.messages.on("connected", (_, player, tags) => {
    Archipelago.apLog.addMessage(new QuestLogMessage(san`${player.alias} joined playing ${player.game} - ${JSON.stringify(tags)}`));
    Archipelago.events.emit("apLogUpdated");
})
Archipelago.client.messages.on("disconnected", (_, player) => {
    Archipelago.apLog.addMessage(new QuestLogMessage(san`${player.alias} playing ${player.game} left.`));
    Archipelago.events.emit("apLogUpdated");
})
Archipelago.client.messages.on("countdown", (_, value, tags) => {
    Archipelago.apCountdown.current = value;
})

Archipelago.giftManager.on("giftReceived", (gift) => {
    Archipelago.receiveGift(gift);
})

// Check equivalence
fetch("/equivalence.json")
    .then(response => response.json())
    .then(json => Archipelago.equivalence = json)
    .catch(err => {
        console.log("Unable to retrieve version equivalence information");
        console.log(err);
    })

window.archipelago = Archipelago;