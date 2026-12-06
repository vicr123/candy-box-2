import { TrackerFooter } from "./TrackerFooter";
import {useTracker} from "./useTrackerController";
import {LocationsTracker} from "./LocationsTracker";
import {NavigationTracker} from "./NavigationTracker";
import {Window} from "../Window";
import {Archipelago} from "../../Archipelago";
import {useTranslation} from "react-i18next";

export function TrackerWindow() {
    const {currentTab} = useTracker();
    const {t} = useTranslation();

    const onClose = () => {
        Archipelago.trackerOpen.current = false
    };

    return <Window title={t("tracker")} onClose={onClose}>
        <>
            {currentTab == "locations" && <LocationsTracker />}
            {currentTab == "navigation" && <NavigationTracker />}
            <TrackerFooter/>
        </>
    </Window>
}