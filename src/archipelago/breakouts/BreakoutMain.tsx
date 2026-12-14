import {createRoot} from "react-dom/client";
import {Fragment, ReactNode, StrictMode, useEffect, useRef, useState} from "react";
import {Archipelago} from "../Archipelago";
import {TrackerWindow} from "./tracker/TrackerWindow";
import {I18nextProvider} from "react-i18next";
import {i18n} from "../../i18n";
import {TrackerContext, useTrackerController} from "./tracker/useTrackerController";
import {TextClientWindow} from "./textClient/TextClientWindow";
import {ResumeWindow} from "./resume/ResumeWindow";
import {useObservable} from "./useObservable";
import React from "react";

createRoot(document.getElementById("trackerRoot")!).render(<StrictMode>
    <BreakoutMain/>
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
            <WindowManager windows={[
                {
                    visible: trackerOpen,
                    window: (onRaise) => <TrackerWindow onRaise={onRaise} />,
                    key: "tracker"
                },
                {
                    visible: textClientOpen,
                    window: (onRaise) => <TextClientWindow onRaise={onRaise} />,
                    key: "textClient"
                },
                {
                    visible: resumeOpen,
                    window: (onRaise) => <ResumeWindow onRaise={onRaise} />,
                    key: "resume"
                }
            ]} />
        </TrackerContext>
    </I18nextProvider>
}

interface WindowManagerWindow {
    visible: boolean;
    window: (onRaise: () => void) => ReactNode;
    key: string
}

function WindowManager({windows}: {
    windows: WindowManagerWindow[]
}) {
    const maxRef = useRef(windows.length);
    const [ordering, setOrdering] = useState(Object.fromEntries(windows.map((window, i) => [window.key, i])));

    return windows.map((window, i) => {
        if (!window.visible) {
            return [window.key, null] as const;
        }

        const onRaise = () => {
            setOrdering(ordering => ({
                ...ordering,
                [window.key]: maxRef.current++
            }))
        }

        return [window.key, <Fragment key={i}>
            {window.window(onRaise)}
        </Fragment>] as const;
    })
        .sort(([a], [b]) => ordering[a] - ordering[b])
        .map(([, element]) => element);
}