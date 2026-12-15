"use client";

import {
  AnimatePresence,
  motion,
  type MotionValue,
  type SpringOptions,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const DEFAULT_MAGNIFICATION = 64;
const DEFAULT_DISTANCE = 140;
const DEFAULT_PANEL_HEIGHT = 60;

interface DockContextValue {
  mouseX: MotionValue<number>;
  spring: SpringOptions;
  magnification: number;
  distance: number;
}

const DockContext = createContext<DockContextValue | undefined>(undefined);

function useDock() {
  const ctx = useContext(DockContext);
  if (!ctx) {
    throw new Error("useDock must be used within a DockProvider");
  }
  return ctx;
}

interface DockProps {
  children: ReactNode;
  className?: string;
  distance?: number;
  panelHeight?: number;
  magnification?: number;
  spring?: SpringOptions;
}

export function Dock({
  children,
  className = "",
  spring = { mass: 0.1, stiffness: 150, damping: 12 },
  magnification = DEFAULT_MAGNIFICATION,
  distance = DEFAULT_DISTANCE,
  panelHeight = DEFAULT_PANEL_HEIGHT,
}: DockProps) {
  const mouseX = useMotionValue(Infinity);
  const isHovered = useMotionValue(0);

  const maxHeight = useMemo(
    () => Math.max(panelHeight, magnification + magnification / 2 + 4),
    [magnification, panelHeight]
  );

  const heightRow = useTransform(isHovered, [0, 1], [panelHeight, maxHeight]);
  const height = useSpring(heightRow, spring);

  return (
    <motion.div
      style={{ height, scrollbarWidth: "none" }}
      className="mx-2 flex max-w-full items-end overflow-x-auto"
    >
      <motion.div
        onMouseMove={({ pageX }) => {
          isHovered.set(1);
          mouseX.set(pageX);
        }}
        onMouseLeave={() => {
          isHovered.set(0);
          mouseX.set(Infinity);
        }}
        className={`mx-auto flex w-fit items-end gap-3 rounded-full border border-[#472847] bg-[#101316]/90 px-4 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.65)] backdrop-blur-xl ${className}`}
        style={{ height: panelHeight }}
        role="toolbar"
        aria-label="Mobile navigation dock"
      >
        <DockContext.Provider
          value={{ mouseX, spring, distance, magnification }}
        >
          {children}
        </DockContext.Provider>
      </motion.div>
    </motion.div>
  );
}

interface DockItemProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}

export function DockItem({ children, className = "", onClick }: DockItemProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { distance, magnification, mouseX, spring } = useDock();
  const isHovered = useMotionValue(0);

  const mouseDistance = useTransform(mouseX, (val) => {
    const domRect = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return val - domRect.x - domRect.width / 2;
  });

  const widthTransform = useTransform(
    mouseDistance,
    [-distance, 0, distance],
    [42, magnification, 42]
  );

  const width = useSpring(widthTransform, spring);

  return (
    <motion.div
      ref={ref}
      style={{ width }}
      whileTap={{ scale: 0.88 }}
      onHoverStart={() => isHovered.set(1)}
      onHoverEnd={() => isHovered.set(0)}
      onFocus={() => isHovered.set(1)}
      onBlur={() => isHovered.set(0)}
      onClick={onClick}
      className={`relative inline-flex aspect-square cursor-pointer items-center justify-center ${className}`}
    >
      {Children.map(children, (child) => {
        if (isValidElement(child)) {
          return cloneElement(
            child as ReactElement<{
              width?: MotionValue<number>;
              isHovered?: MotionValue<number>;
            }>,
            { width, isHovered }
          );
        }
        return child;
      })}
    </motion.div>
  );
}

interface DockLabelProps {
  children: ReactNode;
  className?: string;
  isHovered?: MotionValue<number>;
}

export function DockLabel({
  children,
  className = "",
  isHovered,
}: DockLabelProps) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (!isHovered) return;
    const unsubscribe = isHovered.on("change", (latest) => {
      setIsVisible(latest === 1);
    });
    return () => unsubscribe();
  }, [isHovered]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: 0 }}
          animate={{ opacity: 1, y: -10 }}
          exit={{ opacity: 0, y: 0 }}
          transition={{ duration: 0.2 }}
          className={`pointer-events-none absolute -top-7 left-1/2 w-fit -translate-x-1/2 whitespace-pre rounded-md border border-[#472847] bg-[#2E1A2E] px-2 py-0.5 text-[11px] font-semibold text-[#F8F6FA] shadow-md ${className}`}
          role="tooltip"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface DockIconProps {
  children: ReactNode;
  className?: string;
  width?: MotionValue<number>;
}

export function DockIcon({ children, className = "", width }: DockIconProps) {
  const fallbackWidth = useMotionValue(42);
  const widthTransform = useTransform(
    width ?? fallbackWidth,
    (val) => val / 2
  );

  return (
    <motion.div
      style={{ width: widthTransform }}
      className={`flex items-center justify-center ${className}`}
    >
      {children}
    </motion.div>
  );
}
