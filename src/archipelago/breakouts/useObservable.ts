import {useEffect, useState} from "react";
import {Archipelago, createObservable} from "../Archipelago";

type Observable<T> = ReturnType<typeof createObservable<T>>

export function useObservable<T>(observable: Observable<T>) {
    const [observableState, setObservableState] = useState(observable.current)

    useEffect(() => {
        const updateObservableState = () => {
            setObservableState(observable.current)
        }

        Archipelago.events.on(observable.event, updateObservableState);
        return () => {
            Archipelago.events.off(observable.event, updateObservableState);
        }
    }, [])

    const setObservable = (newValue: T) => {
        observable.current = newValue;
    }

    return [observableState, setObservable] as const;
}