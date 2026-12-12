import { createRoot } from "react-dom/client";
import {StrictMode, useEffect, useState} from "react";
import {Archipelago} from "../Archipelago";
import {TrackerWindow} from "./tracker/TrackerWindow";
import {I18nextProvider} from "react-i18next";
import {i18n} from "../../i18n";
import {TrackerContext, useTrackerController} from "./tracker/useTrackerController";
import {TextClientWindow} from "./textClient/TextClientWindow";
import {ResumeWindow} from "./resume/ResumeWindow";
import {useObservable} from "./useObservable";

createRoot(document.getElementById("trackerRoot")!).render(<StrictMode>
    <BreakoutMain />
</StrictMode>)

function BreakoutMain() {
    const [trackerOpen] = useObservable(Archipelago.trackerOpen);
    const [textClientOpen] = useObservable(Archipelago.textClientOpen);
    const [resumeOpen] = useObservable(Archipelago.resumeOpen);
    const controller = useTrackerController();

    if (!trackerOpen && !textClientOpen && !resumeOpen) {
        return null;
    }

    return <I18nextProvider i18n={i18n} defaultNS={"tracker"}>
        <TrackerContext value={controller}>
            {trackerOpen && <TrackerWindow />}
            {textClientOpen && <TextClientWindow />}
            {resumeOpen && <ResumeWindow />}
        </TrackerContext>
    </I18nextProvider>
}