import {Dispatch, MouseEvent, ReactNode, SetStateAction, useRef, useState} from "react";
import Draggable from "react-draggable";
import Styles from "./window.module.css";

const RESIZE_MARGIN = 8;
type ResizeEdge = 'top' | 'right' | 'bottom' | 'left' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | null;

export function Window({title, onClose, children, initialWidth, initialHeight, onRaise}: {
    title: string,
    onClose: () => void,
    children: ReactNode,
    initialWidth?: number;
    initialHeight?: number;
    onRaise: () => void;
}) {
    const [rolledUp, setRolledUp] = useState(false)
    const nodeRef = useRef<HTMLDivElement>({} as any);

    const [width, setWidth] = useState(initialWidth ?? 400);
    const [height, setHeight] = useState(initialHeight ?? 700);
    const [position, setPosition] = useState({x: 100, y: 100})
    const [cursor, setCursor] = useState('default');
    const [isResizing, setIsResizing] = useState(false);

    const getResizeEdge = (e: MouseEvent<HTMLDivElement>): ResizeEdge => {
        if (rolledUp) {
            return null;
        }

        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        const nearTop = y < RESIZE_MARGIN;
        const nearBottom = y > rect.height - RESIZE_MARGIN;
        const nearLeft = x < RESIZE_MARGIN;
        const nearRight = x > rect.width - RESIZE_MARGIN;

        if (nearTop && nearLeft) return 'top-left';
        if (nearTop && nearRight) return 'top-right';
        if (nearBottom && nearLeft) return 'bottom-left';
        if (nearBottom && nearRight) return 'bottom-right';
        if (nearTop) return 'top';
        if (nearBottom) return 'bottom';
        if (nearLeft) return 'left';
        if (nearRight) return 'right';

        return null;
    };

    const getCursor = (edge: ResizeEdge): string => {
        switch (edge) {
            case 'top':
            case 'bottom':
                return 'ns-resize';
            case 'left':
            case 'right':
                return 'ew-resize';
            case 'top-left':
            case 'bottom-right':
                return 'nwse-resize';
            case 'top-right':
            case 'bottom-left':
                return 'nesw-resize';
            default:
                return 'default';
        }
    };

    const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
        if (isResizing) return;

        const edge = getResizeEdge(e);
        setCursor(getCursor(edge));
    };

    const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
        const edge = getResizeEdge(e);
        if (!edge) return;

        e.preventDefault();
        e.stopPropagation();
        setIsResizing(true);
        console.log("rs");

        const startX = e.clientX;
        const startY = e.clientY;
        const startWidth = width;
        const startHeight = height;
        const rect = nodeRef.current.getBoundingClientRect();
        const startLeft = position.x;
        const startTop = position.y;

        const handleMouseMove = (e: MouseEvent) => {
            const deltaX = e.clientX - startX;
            const deltaY = e.clientY - startY;

            if (edge.includes('right')) {
                setWidth(Math.max(200, startWidth + deltaX));
            }
            if (edge.includes('left')) {
                const newWidth = Math.max(200, startWidth - deltaX);
                setWidth(newWidth);

                const newLeft = startLeft + (startWidth - newWidth);
                setPosition(pos => ({x: newLeft, y: pos.y}))
            }
            if (edge.includes('bottom')) {
                setHeight(Math.max(200, startHeight + deltaY));
            }
            if (edge.includes('top')) {
                const newHeight = Math.max(200, startHeight - deltaY);
                setHeight(newHeight);

                const newTop = startTop + (startHeight - newHeight);
                setPosition(pos => ({x: pos.x, y: newTop}))
            }
        };

        const handleMouseUp = () => {
            setIsResizing(false);
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    };

    return <div style={{position: "fixed", width: 0, height: 0}}>
        <Draggable
            nodeRef={nodeRef}
            position={position}
            onDrag={(e, delta) => setPosition({x: delta.x, y: delta.y})}
            handle={`.${Styles.trackerHeader}`}
        >
            <div ref={nodeRef} onMouseDownCapture={onRaise}>
                <div
                    className={Styles.trackerWrapper}
                    style={{width: `${width}px`, height: rolledUp ? undefined : `${height}px`, cursor}}
                    onMouseMove={handleMouseMove}
                    onMouseDown={handleMouseDown}
                    onMouseLeave={() => !isResizing && setCursor('default')}
                >
                    <div
                        className={[Styles.trackerWindow, ...(rolledUp ? [Styles.rolledUp] : [])].join(" ")}
                    >
                        <TitleBar title={title} setRolledUp={setRolledUp} onClose={onClose} />
                        {!rolledUp && children}
                    </div>
                </div>
            </div>
        </Draggable>
    </div>
}

export function TitleBar({title, setRolledUp, onClose}: {
    title: string,
    setRolledUp: Dispatch<SetStateAction<boolean>>;
    onClose: () => void;
}) {
    return <div className={Styles.trackerHeader}>
        <div>{title}</div>
        <div style={{flexGrow: 1}} />
        <div className={Styles.closeButton} onClick={() => setRolledUp(rolledUp => !rolledUp)}>&mdash;</div>
        <span>&nbsp;</span>
        <div className={Styles.closeButton} onClick={onClose}>x</div>
    </div>
}
