import stringArgv from "string-argv";
import {Archipelago, MessageEntry} from "./Archipelago";
import {
    clientStatuses,
    ColorMessageNode,
    ItemMessageNode,
    LocationMessageNode,
    MessageNode,
    PlayerMessageNode,
    TextualMessageNode
} from "archipelago.js";

interface ArchipelagoCommandWithArity {
    fn: (...args: string[]) => Promise<void>;
    description: string;
    args: Record<string, string>
}

const commands = {
    "/help": [
        {
            fn: async () => {
                for (const [command, overloads] of Object.entries(commands)) {
                    for (const overload of overloads) {
                        pushNodes(new ColorMessageNode(Archipelago.client, {
                            text: `${command} ${Object.keys(overload.args).map(arg => `[${arg}]`).join(" ")}`,
                            type: "color",
                            color: "bold"
                        }))
                        pushNodes(new TextualMessageNode(Archipelago.client, {
                            text: `    ${overload.description}`,
                            type: "text"
                        }))
                    }
                }
            },
            description: "Prints the help listing",
            args: {}
        }
    ],
    "/received": [
        {
            fn: async () => {
                const received = Archipelago.client.items.received;
                pushNodes(new TextualMessageNode(Archipelago.client, {
                    type: "text",
                    text: `${received.length} received items, sorted by time:`
                }));

                for (const item of received) {
                    pushNodes(
                        new ItemMessageNode(Archipelago.client, {
                            type: "item_id",
                            text: item.id.toString(),
                            player: item.receiver.slot,
                            flags: item.flags
                        }, {
                            flags: item.flags,
                            item: item.id,
                            location: item.locationId,
                            player: item.sender.slot
                        }, item.receiver),
                        new TextualMessageNode(Archipelago.client, {
                            type: "text",
                            text: ` from `
                        }),
                        new LocationMessageNode(Archipelago.client, {
                            type: "location_id",
                            player: item.sender.slot,
                            text: item.locationId.toString(),
                        }),
                        new TextualMessageNode(Archipelago.client, {
                            type: "text",
                            text: ` by `
                        }),
                        new PlayerMessageNode(Archipelago.client, {
                            type: "player_id",
                            text: item.sender.slot.toString()
                        })
                    )
                }
            },
            description: "Lists all received items",
            args: {}
        }
    ],
    "/ready": [
        {
            fn: async () => {
                const status = await Archipelago.client.players.self.fetchStatus();
                if (status == clientStatuses.ready) {
                    Archipelago.client.updateStatus(clientStatuses.connected);
                    pushNodes(new TextualMessageNode(Archipelago.client, {
                        type: "text",
                        text: `Unreadied.`
                    }));
                } else if (status == clientStatuses.goal) {
                    pushNodes(new ColorMessageNode(Archipelago.client, {
                        text: `The goal in this world has already been reached.`,
                        type: "color",
                        color: "red"
                    }))
                } else {
                    Archipelago.client.updateStatus(clientStatuses.ready);
                    pushNodes(new TextualMessageNode(Archipelago.client, {
                        type: "text",
                        text: `Readied up.`
                    }));
                }
            },
            description: "Send ready status to server",
            args: {}
        }
    ],
    "/missing": [
        {
            fn: async () => {
                const missing = Archipelago.client.room.missingLocations;
                pushNodes(new TextualMessageNode(Archipelago.client, {
                    type: "text",
                    text: `${missing.length} remaining locations:`
                }));

                for (const locationId of missing) {
                    pushNodes(
                        new LocationMessageNode(Archipelago.client, {
                            type: "location_id",
                            player: Archipelago.client.players.self.slot,
                            text: locationId.toString(),
                        }),
                    )
                }
            },
            description: "List all missing location checks",
            args: {}
        }
    ],
    "/completed": [
        {
            fn: async () => {
                const missing = Archipelago.client.room.checkedLocations;
                pushNodes(new TextualMessageNode(Archipelago.client, {
                    type: "text",
                    text: `${missing.length} completed locations:`
                }));

                for (const locationId of missing) {
                    pushNodes(
                        new LocationMessageNode(Archipelago.client, {
                            type: "location_id",
                            player: Archipelago.client.players.self.slot,
                            text: locationId.toString(),
                        }),
                    )
                }
            },
            description: "List completed location checks",
            args: {}
        }
    ]
} as Record<string, ArchipelagoCommandWithArity[]>;

function pushOuterNodes(grouping: MessageEntry["grouping"], ...nodes: MessageNode[]) {
    Archipelago.messageHistory.push({nodes: nodes, grouping: grouping});
    Archipelago.events.emit("messageHistoryChanged");
}

function pushNodes(...nodes: MessageNode[]) {
    pushOuterNodes("middle", ...nodes);
}

export async function executeArchipelagoCommand(input: string) {
    const args = stringArgv(input);

    if (args.length == 0 || !args[0].startsWith("/")) {
        // This is not a command
        Archipelago.sendMessage(input);
        return;
    }

    pushOuterNodes(undefined, new ColorMessageNode(Archipelago.client, {
        text: input,
        type: "color",
        color: "magenta"
    }))

    const [commandName, ...commandArgs] = args;
    const command = commands[commandName];
    if (!command) {
        pushOuterNodes("end", new ColorMessageNode(Archipelago.client, {
            text: `The ${commandName} command does not exist.`,
            type: "color",
            color: "red"
        }))
        return;
    }

    const aritious = command.find(x => x.fn.length == commandArgs.length);
    if (!aritious) {
        const arities = command.map(x => x.fn.length.toString()).join(", ");
        if (command.length == 1 && arities == "1") {
            pushOuterNodes("end", new ColorMessageNode(Archipelago.client, {
                text: `The ${commandName} command takes ${arities} argument.`,
                type: "color",
                color: "red"
            }))
        } else if (command.length == 1) {
            pushOuterNodes("end", new ColorMessageNode(Archipelago.client, {
                text: `The ${commandName} command takes ${arities} arguments.`,
                type: "color",
                color: "red"
            }))
        } else {
            pushOuterNodes("end", new ColorMessageNode(Archipelago.client, {
                text: `The ${commandName} command takes either ${arities} arguments.`,
                type: "color",
                color: "red"
            }))
        }
        return;
    }

    try {
        await aritious.fn(...commandArgs);

        Archipelago.messageHistory[Archipelago.messageHistory.length - 1].grouping = "end";
        Archipelago.events.emit("messageHistoryChanged");
    } catch (e) {
        console.error(e);
        pushOuterNodes("end", new ColorMessageNode(Archipelago.client, {
            text: `An error occurred running the ${commandName} command. Check the browser console for more details.`,
            type: "color",
            color: "red"
        }))
    }
}