import { createRoot } from "react-dom/client";
import {StrictMode, useEffect, useState} from "react";
import {Archipelago} from "../Archipelago";
import {TrackerWindow} from "./tracker/TrackerWindow";
import {I18nextProvider} from "react-i18next";
import {i18n} from "../../i18n";
import {TrackerContext, useTrackerController} from "./tracker/useTrackerController";
import {TextClientWindow} from "./textClient/TextClientWindow";

createRoot(document.getElementById("trackerRoot")!).render(<StrictMode>
    <BreakoutMain />
</StrictMode>)

function BreakoutMain() {
    const [trackerOpen, setTrackerOpen] = useState(false)
    const [textClientOpen, setTextClientOpen] = useState(false)
    const controller = useTrackerController();

    useEffect(() => {
        const updateTrackerOpen = () => {
            setTrackerOpen(Archipelago.trackerOpen.current)
        }
        const updateTextClientOpen = () => {
            setTextClientOpen(Archipelago.textClientOpen.current);
        }

        Archipelago.events.on("trackerOpenChanged", updateTrackerOpen);
        Archipelago.events.on("textClientOpenChanged", updateTextClientOpen);
        return () => {
            Archipelago.events.off("trackerOpenChanged", updateTrackerOpen);
            Archipelago.events.off("textClientOpenChanged", updateTextClientOpen);
        }
    }, [])

    if (!trackerOpen && !textClientOpen) {
        return null;
    }

    return <I18nextProvider i18n={i18n} defaultNS={"tracker"}>
        <TrackerContext value={controller}>
            {trackerOpen && <TrackerWindow />}
            {textClientOpen && <TextClientWindow />}
        </TrackerContext>
    </I18nextProvider>
}