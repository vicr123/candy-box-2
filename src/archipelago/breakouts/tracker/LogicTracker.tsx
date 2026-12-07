import {useTracker} from "./useTrackerController";
import Styles from "./LogicTracker.module.css";
import {LogicalStep} from "./useLogicTracker";
import {TrackerRuleExpression} from "./dataPackage";
import {useMemo} from "react";
import {useTranslation} from "react-i18next";

export function LogicTracker() {
    const {
        dataPackageManager: {
            loadedDataPackage,
        },
        logic: {
            logicalSteps,
            currentLocation,
            setCurrentLocation
        },
    } = useTracker();

    const {t} = useTranslation();

    return <div className={Styles.logic}>
        <select className={Styles.selection} onChange={e => setCurrentLocation(Number(e.target.value))} value={currentLocation}>
            {Object.entries(loadedDataPackage.locations).sort((a, b) => Number(a) - Number(b)).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <div className={Styles.logicBody}>
            {logicalSteps.map(step => <LogicGroup key={JSON.stringify(step)} step={step} />)}
        </div>
        <div className={Styles.feedbackNote}>
            {t("logicTrackerFeedbackNote")}
        </div>
    </div>
}

export function LogicGroup({step}: {step: LogicalStep}) {
    const classes = [Styles.logicGroup, step.reachable ? Styles.reachable : Styles.notReachable];
    return <div className={classes.join(" ")}>
        <span className={Styles.stepExplanation}>{step.explanation}</span>
        <div className={Styles.rootExpression}>
            <RuleExpression rule={step.rule} />
        </div>
    </div>
}

export function RuleExpression({rule}: {rule: TrackerRuleExpression}) {
    const {
        dataPackageManager: {
            evaluateRule
        }
    } = useTracker();

    const {t} = useTranslation();

    const reachable = useMemo(() => {
        return evaluateRule(rule)
    }, [rule]);

    const classes = reachable ? Styles.reachable : Styles.notReachable;

    switch (rule.rule) {
        case "True_":
            return <div className={classes}>{t("logicTrue")}</div>
        case "And": {
            const children = rule.children.filter(x => x.rule != "True_");
            return <div className={[Styles.booleanExpression, classes].join(" ")}>
                <div className={Styles.operator}>{t("booleanAnd").toLocaleUpperCase()}</div>
                <div className={Styles.expressionList}>
                    {
                        children.map(child => [
                            <RuleExpression rule={child} key={JSON.stringify(child)} />,
                        ])
                    }
                </div>
            </div>
        }
        case "Or": {
            const children = rule.children.filter(x => x.rule != "False_");
            return <div className={[Styles.booleanExpression, classes].join(" ")}>
                <div className={Styles.operator}>{t("booleanOr").toLocaleUpperCase()}</div>
                <div className={Styles.expressionList}>
                    {
                        children.map(child => [
                            <RuleExpression rule={child} key={JSON.stringify(child)} />,
                        ])
                    }
                </div>
            </div>
        }
        case "HasCount": {
            const inequality = {
                0: "logicItemInequalityEqual",
                1: "logicItemInequalityLess",
                2: "logicItemInequalityLessEqual",
                3: "logicItemInequalityGreater",
                4: "logicItemInequalityGreaterEqual"
            }[rule.args.inequality];
            return <div className={classes}>{t(inequality, {number: rule.args.required, item: rule.args.item})}</div>
        }
        case "CanReachRegion": {
            return <div className={classes}>{t("logicRegion", {region: rule.args.region_name})}</div>
        }
        case "Has": {
            if (rule.args.count == 1) {
                return <div className={classes}>{t("logicItemCountOne", {item: rule.args.item_name})}</div>
            } else {
                return <div className={classes}>{t("logicItemCountMulti", {number: rule.args.count, item: rule.args.item_name})}</div>
            }
        }
        case "False_":
            return <div className={classes}>{t("logicFalse")}</div>
        case "CanReachLocation": {
            return <div className={classes}>{t("logicLocation", {location: rule.args.location_name})}</div>
        }
        case "HasStartWeapon": {
            return <div className={classes}>{t("logicStartWeapon", {weapon: rule.args.weapon})}</div>
        }
    }
}