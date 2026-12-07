import {createContext, useContext, useState} from "react";
import { useTrackerDataPackage } from "./dataPackage";
import {useLocationTracker} from "./locations";
import {useArchipelagoData} from "./useArchipelagoData";
import {useNavigationTracker} from "./navigation";
import {useLogicTracker} from "./useLogicTracker";

type TrackerTab = "locations" | "navigation" | "logic";

export function useTrackerController() {
    const [currentTab, setCurrentTab] = useState<TrackerTab>("locations")

    const archipelagoData = useArchipelagoData();
    const dataPackageManager = useTrackerDataPackage(archipelagoData);
    const locations = useLocationTracker(archipelagoData, dataPackageManager);
    const navigation = useNavigationTracker(archipelagoData, dataPackageManager);
    const logic = useLogicTracker(archipelagoData, dataPackageManager);

    return {
        currentTab,
        setCurrentTab,

        archipelagoData,
        dataPackageManager,
        locations,
        navigation,
        logic
    }
}

export type TrackerController = ReturnType<typeof useTrackerController>;

export const TrackerContext = createContext<TrackerController>(undefined!);

export function useTracker() {
    return useContext(TrackerContext);
}
