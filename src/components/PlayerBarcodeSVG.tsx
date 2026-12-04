import React, { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

interface PlayerBarcodeSVGProps {
  value: string;
  height?: number;
  barWidth?: number;
  fontSize?: number;
  margin?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * High-resolution 1D CODE128 SVG Barcode component.
 * Uses pure #FFFFFF background, #000000 bars, >=10px quiet-zone margin,
 * and displayValue: true for immediate external HID/laser scanner compatibility.
 */
export const PlayerBarcodeSVG: React.FC<PlayerBarcodeSVGProps> = ({
  value,
  height = 24,
  barWidth = 1.15,
  fontSize = 9,
  margin = 10,
  className,
  style,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const safeValue = String(value || "").replace(/[^A-Za-z0-9]/g, "") || "000000000000001";

  useEffect(() => {
    if (!svgRef.current) return;
    try {
      JsBarcode(svgRef.current, safeValue, {
        format: "CODE128",
        lineColor: "#000000",
        background: "#FFFFFF",
        width: barWidth,
        height,
        displayValue: true,
        fontSize,
        font: "monospace",
        fontOptions: "bold",
        textMargin: 2,
        margin: Math.max(10, margin),
        marginTop: 2,
        marginBottom: 2,
      });
    } catch (err) {
      console.error("JsBarcode render error:", err);
    }
  }, [safeValue, height, barWidth, fontSize, margin]);

  return (
    <svg
      ref={svgRef}
      shapeRendering="crispEdges"
      className={className}
      style={{
        backgroundColor: "#FFFFFF",
        display: "block",
        maxWidth: "100%",
        height: "auto",
        ...style,
      }}
    />
  );
};
