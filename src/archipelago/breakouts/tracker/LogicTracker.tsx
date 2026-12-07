import {useTracker} from "./useTrackerController";
import Styles from "./LogicTracker.module.css";
import {LogicalStep} from "./useLogicTracker";
import {TrackerRuleExpression} from "./dataPackage";
import {useMemo} from "react";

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

    return <div className={Styles.logic}>
        <select className={Styles.selection} onChange={e => setCurrentLocation(Number(e.target.value))} value={currentLocation}>
            {Object.entries(loadedDataPackage.locations).sort((a, b) => Number(a) - Number(b)).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <div className={Styles.logicBody}>
            {logicalSteps.map(step => <LogicGroup key={JSON.stringify(step)} step={step} />)}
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

    const reachable = useMemo(() => {
        return evaluateRule(rule)
    }, [rule]);

    const classes = reachable ? Styles.reachable : Styles.notReachable;

    switch (rule.rule) {
        case "True_":
            return <div className={classes}>Yes</div>
        case "And": {
            const children = rule.children.filter(x => x.rule != "True_");
            return <div className={[Styles.booleanExpression, classes].join(" ")}>
                <div className={Styles.operator}>AND</div>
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
                <div className={Styles.operator}>OR</div>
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
                0: "exactly",
                1: "less than",
                2: "less than or equal to",
                3: "more than",
                4: "more than or equal to"
            }[rule.args.inequality];
            return <div className={classes}>Have {inequality} {rule.args.required} {rule.args.item}</div>
        }
        case "CanReachRegion":{
            return <div className={classes}>Can reach {rule.args.region_name}</div>
        }
        case "Has": {
            return <div className={classes}>Have at least {rule.args.count} {rule.args.item_name}</div>
        }
        case "False_":
            return <div className={classes}>No</div>
        case "CanReachLocation": {
            return <div className={classes}>Can get to {rule.args.location_name}</div>
        }
        case "HasStartWeapon": {
            return <div className={classes}>Start with weapon {rule.args.weapon}</div>
        }
    }
}