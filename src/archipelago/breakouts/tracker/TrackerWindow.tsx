import { TrackerFooter } from "./TrackerFooter";
import {useTracker} from "./useTrackerController";
import {LocationsTracker} from "./LocationsTracker";
import {NavigationTracker} from "./NavigationTracker";
import {Window} from "../Window";
import {Archipelago} from "../../Archipelago";
import {useTranslation} from "react-i18next";
import {LogicTracker} from "./LogicTracker";

export function TrackerWindow({onRaise}: {onRaise: () => void}) {
    const {currentTab} = useTracker();
    const {t} = useTranslation();

    const onClose = () => {
        Archipelago.trackerOpen.current = false
    };

    return <Window title={t("tracker")} onClose={onClose} onRaise={onRaise}>
        <>
            {currentTab == "locations" && <LocationsTracker />}
            {currentTab == "navigation" && <NavigationTracker />}
            {currentTab == "logic" && <LogicTracker />}
            <TrackerFooter/>
        </>
    </Window>
}