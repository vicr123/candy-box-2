import {Window} from "../Window";
import {Archipelago} from "../../Archipelago";
import {useObservable} from "../useObservable";
import {useMemo} from "react";
import Styles from "./ResumeWindow.module.css";
import {useTranslation} from "react-i18next";

export function ResumeWindow({onRaise}: {onRaise: () => void}) {
    const [, setResumeOpen] = useObservable(Archipelago.resumeOpen);
    const [resumeItems, setResumeItems] = useObservable(Archipelago.resumeItems);

    const {t} = useTranslation();

    const groupedItems = useMemo(() => {
        return [...Map.groupBy(resumeItems, (item) => item.id).values()];
    }, [resumeItems]);

    const dismiss = () => {
        setResumeOpen(false);
        setResumeItems([]);
    }

    return <Window title={t("resume")} onClose={dismiss} initialWidth={600} initialHeight={400} onRaise={onRaise}>;
        <div className={Styles.container}>
            <span>{t("resumeText")}</span>
            {groupedItems.map((items) => {
                return <span key={items[0].id}>{items.length.toString().padStart(3, " ")}x {items[0].name}</span>
            })}
        </div>
    </Window>
}