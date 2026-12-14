import {Window} from "../Window";
import {Archipelago, MessageEntry} from "../../Archipelago";
import {useEffect, useMemo, useRef, useState} from "react";
import Styles from "./TextClient.module.css";
import {MessageNode} from "archipelago.js";
import {executeArchipelagoCommand} from "../../ArchipelagoCommandEngine";
import {Button} from "../../../react/Button";
import {useTranslation} from "react-i18next";

export function TextClientWindow({onRaise}: {onRaise: () => void}) {
    const [message, setMessage] = useState("")
    const [messageHistory, setMessageHistory] = useState([...Archipelago.messageHistory]);
    const textAreaRef = useRef<HTMLDivElement>(null);
    const textAreaAtBottom = useRef(true);

    const {t} = useTranslation();

    useEffect(() => {
        const messageHistoryChangedListener = () => {
            setMessageHistory([...Archipelago.messageHistory]);
        };

        Archipelago.events.on("messageHistoryChanged", messageHistoryChangedListener);
        return () => {
            Archipelago.events.off("messageHistoryChanged", messageHistoryChangedListener);
        }
    }, []);

    const submitMessage = () => {
        if (message == "") {
            return;
        }

        queueMicrotask(() => {
            void executeArchipelagoCommand(message);
        })
        setMessage("");
    }

    const messageAreaKeyDownHandler = (event: KeyboardEvent) => {
        if (event.key === "Enter") {
            submitMessage();
        }
    }

    const checkScroll = () => {
        const textArea = textAreaRef.current;
        if (!textArea) {
            return;
        }

        textAreaAtBottom.current = textArea.scrollHeight - textArea.scrollTop - textArea.clientHeight <= 5;
    }

    useEffect(() => {
        const textArea = textAreaRef.current;
        if (textArea && textAreaAtBottom.current) {
            // Keep scrolled to the bottom
            textArea.scrollTop = textArea.scrollHeight;
        }
    }, [messageHistory])

    return <Window title={t("textClient")} onClose={() => Archipelago.textClientOpen.current = false} initialWidth={600} initialHeight={400} onRaise={onRaise}>
        <div className={Styles.textArea} ref={textAreaRef} onScroll={checkScroll}>
            <div style={{flexGrow: 1}} />
            {messageHistory.map((message, idx) => <MessageItem nodes={message} key={`${idx}-${message.grouping}`} />)}
        </div>
        <div className={Styles.messageArea}>
            <input type={"text"} value={message} onChange={(e) => setMessage(e.target.value)} className={`${Styles.messageField} noHotkeys`} placeholder={"Message"} onKeyDown={messageAreaKeyDownHandler} />
            <Button onClick={() => submitMessage()}>Send</Button>
        </div>
    </Window>
}

export function MessageItem({nodes}: {
    nodes: MessageEntry
}) {
    const grouping = useMemo(() => {
        switch (nodes.grouping) {
            case "begin":
                return <span>╭&nbsp;</span>
            case "middle":
                return <span>│&nbsp;</span>
            case "end":
                return <span>╰&nbsp;</span>
            default:
                return null;
        }
    }, []);
    return <div className={Styles.messageItem}>
        {grouping}
        {nodes.nodes.map((node, idx) => <MessageNodeEl key={idx} node={node} />)}
    </div>
}

function MessageNodeEl({node}: {
    node: MessageNode
}) {
    const className = useMemo(() => {
        switch (node.type) {
            case "text":
                return undefined;
            case "entrance":
                return Styles.json_entrance;
            case "location":
                return Styles.json_location;
            case "color":
                return Styles[`json_${node.color}`];
            case "player":
                if (node.player.slot == Archipelago.client.players.self.slot && node.player.team == Archipelago.client.players.self.team) {
                    return Styles.json_player_us;
                } else {
                    return Styles.json_player_other;
                }
            case "item": {
                const classes = [Styles.json_item_filler];
                if (node.item.trap) {
                    classes.push(Styles.json_item_trap);
                }
                if (node.item.useful) {
                    classes.push(Styles.json_item_useful);
                }
                if (node.item.progression) {
                    classes.push(Styles.json_item_progression);
                }
                return classes.join(" ");
            }
        }
        return undefined;
    }, [node]);

    return <span className={className}>{node.text}</span>
}