import {ArchipelagoData} from "./useArchipelagoData";
import {TrackerDataPackageManager, TrackerRuleExpression} from "./dataPackage";
import {useMemo, useState} from "react";

export interface LogicalStep {
    reachable: boolean,
    explanation: string,
    rule: TrackerRuleExpression
}

export function useLogicTracker({}: ArchipelagoData, datapackage: TrackerDataPackageManager) {
    const [currentLocation, setCurrentLocation] = useState<number>()

    const logicalSteps = useMemo<LogicalStep[]>(() => {
        if (!currentLocation) {
            return [];
        }

        const rules = datapackage.loadedDataPackage.rules.locations[currentLocation.toString()]
        return rules.map(rule => {
            return {
                reachable: datapackage.evaluateRule(rule.rule),
                explanation: rule.explanation,
                rule: rule.rule
            }
        })
    }, [datapackage.evaluateRule, currentLocation]);

    return {
        logicalSteps,

        currentLocation,
        setCurrentLocation,
    }
}