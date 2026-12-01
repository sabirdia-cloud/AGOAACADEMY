import React from "react";

export interface BagNumberRecord {
  id: number;
  bagNumber: string;
  playerName: string;
  category: string;
  uniformSize: string;
  items: string;
  date: string;
  status: "delivered" | "reserved";
  statusLabel: string;
  notes?: string;
}

export interface BagNumbersReportProps {
  records: BagNumberRecord[];
  unreservedNumbers?: number[];
  selectedStatus?: string;
  selectedCategory?: string;
  academySettings?: any;
}

export function BagNumbersReportTemplate({
  records,
  unreservedNumbers = [],
  selectedStatus = "all",
  selectedCategory = "all",
  academySettings,
}: BagNumbersReportProps) {
  const academyLogo = academySettings?.logo_url?.includes("agoa_academy_logo")
    ? "https://ouskqpcmsldrzgjkksju.supabase.co/storage/v1/object/public/photos/agoa_shield_badge_1791590773652.png"
    : academySettings?.logo_url || "/academy-badge.png";
  const academyName = academySettings?.name || "أكاديمية أجيال وادي العثمانية";
  const currentSeason = academySettings?.current_season || "2024 / 2025";
  const today = new Date().toLocaleDateString("ar-DZ");

  const totalCount = records.length;
  const deliveredCount = records.filter((r) => r.status === "delivered").length;
  const reservedCount = records.filter((r) => r.status === "reserved").length;

  const statusDisplay =
    selectedStatus === "delivered"
      ? "الحقائب المسلمة فقط"
      : selectedStatus === "reserved"
      ? "الحقائب المحجوزة فقط"
      : "المحجوزة والمسلمة";
  const categoryDisplay = selectedCategory === "all" ? "جميع الفئات" : `فئة ${selectedCategory}`;

  // 35 rows per A4 page for comfortable readability
  const ROWS_PER_PAGE = 35;
  const pages: BagNumberRecord[][] = [];
  if (records.length === 0) {
    pages.push([]);
  } else {
    for (let i = 0; i < records.length; i += ROWS_PER_PAGE) {
      pages.push(records.slice(i, i + ROWS_PER_PAGE));
    }
  }
  const totalPages = pages.length;

  const thStyle: React.CSSProperties = {
    backgroundColor: "#0f172a",
    color: "#ffffff",
    padding: "4px 6px",
    textAlign: "center",
    fontWeight: "800",
    fontSize: "7.5pt",
    border: "1px solid #1e293b",
    boxSizing: "border-box",
    lineHeight: 1.2,
  };

  const tdBase: React.CSSProperties = {
    padding: "3px 5px",
    border: "1px solid #cbd5e1",
    fontSize: "7.5pt",
    color: "#1e293b",
    verticalAlign: "middle",
    boxSizing: "border-box",
    lineHeight: 1.2,
  };

  return (
    <div
      id="bag-numbers-report"
      style={{
        direction: "rtl",
        fontFamily: "'Tajawal', 'Cairo', Arial, sans-serif",
        color: "#0f172a",
      }}
    >
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @media print {
          @page {
            size: A4 portrait;
            margin: 6mm 8mm;
          }
          body {
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .a4-bag-page {
            page-break-after: always !important;
            break-after: page !important;
          }
          .a4-bag-page:last-child {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
        }
      `,
        }}
      />

      {pages.map((pageRows, pageIdx) => {
        const isFirstPage = pageIdx === 0;
        const isLastPage = pageIdx === totalPages - 1;
        const pageStartIdx = pageIdx * ROWS_PER_PAGE;

        return (
          <div
            key={pageIdx}
            className="a4-bag-page"
            style={{
              width: "100%",
              maxWidth: "210mm",
              minHeight: "282mm",
              margin: "0 auto",
              padding: "6mm",
              backgroundColor: "#ffffff",
              boxSizing: "border-box",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              border: "1px solid #e2e8f0",
              marginBottom: isLastPage ? "0" : "12px",
            }}
          >
            <div>
              {/* Header */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderBottom: "2.5px solid #0f172a",
                  paddingBottom: "6px",
                  marginBottom: "8px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <img
                    src={academyLogo}
                    alt="شعار الأكاديمية"
                    style={{ width: "42px", height: "42px", objectFit: "contain" }}
                  />
                  <div>
                    <h1 style={{ margin: 0, fontSize: "13pt", fontWeight: "900", color: "#0f172a" }}>
                      {academyName}
                    </h1>
                    <p style={{ margin: "2px 0 0", fontSize: "8pt", color: "#475569", fontWeight: "700" }}>
                      قسم إدارة وتوزيع العتاد الرياضي • الموسم {currentSeason}
                    </p>
                  </div>
                </div>

                <div style={{ textAlign: "left" }}>
                  <div
                    style={{
                      backgroundColor: "#0f172a",
                      color: "#fbbf24",
                      padding: "3px 10px",
                      borderRadius: "6px",
                      fontSize: "9pt",
                      fontWeight: "900",
                    }}
                  >
                    كشف أرقام الحقائب المحجوزة والمسلمة
                  </div>
                  <p style={{ margin: "3px 0 0", fontSize: "7.5pt", color: "#475569", fontWeight: "700" }}>
                    تاريخ الطباعة: {today} • {categoryDisplay} • {statusDisplay}
                  </p>
                </div>
              </div>

              {/* Summary Stats on First Page */}
              {isFirstPage && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, 1fr)",
                    gap: "8px",
                    marginBottom: "8px",
                  }}
                >
                  <div
                    style={{
                      backgroundColor: "#f8fafc",
                      border: "1px solid #cbd5e1",
                      borderRadius: "6px",
                      padding: "5px 8px",
                      textAlign: "center",
                    }}
                  >
                    <div style={{ fontSize: "7pt", color: "#64748b", fontWeight: "700" }}>
                      إجمالي الحقائب المرقمة
                    </div>
                    <div style={{ fontSize: "12pt", fontWeight: "900", color: "#0f172a" }}>
                      {totalCount}
                    </div>
                  </div>
                  <div
                    style={{
                      backgroundColor: "#ecfdf5",
                      border: "1px solid #a7f3d0",
                      borderRadius: "6px",
                      padding: "5px 8px",
                      textAlign: "center",
                    }}
                  >
                    <div style={{ fontSize: "7pt", color: "#047857", fontWeight: "700" }}>
                      الحقائب المسلمة
                    </div>
                    <div style={{ fontSize: "12pt", fontWeight: "900", color: "#059669" }}>
                      {deliveredCount}
                    </div>
                  </div>
                  <div
                    style={{
                      backgroundColor: "#eff6ff",
                      border: "1px solid #bfdbfe",
                      borderRadius: "6px",
                      padding: "5px 8px",
                      textAlign: "center",
                    }}
                  >
                    <div style={{ fontSize: "7pt", color: "#1d4ed8", fontWeight: "700" }}>
                      الحقائب المحجوزة
                    </div>
                    <div style={{ fontSize: "12pt", fontWeight: "900", color: "#2563eb" }}>
                      {reservedCount}
                    </div>
                  </div>
                </div>
              )}

              {/* Table */}
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  tableLayout: "fixed",
                }}
              >
                <thead>
                  <tr>
                    <th style={{ ...thStyle, width: "6%" }}>#</th>
                    <th style={{ ...thStyle, width: "12%" }}>رقم الحقيبة</th>
                    <th style={{ ...thStyle, width: "23%", textAlign: "right" }}>اسم اللاعب</th>
                    <th style={{ ...thStyle, width: "10%" }}>الفئة</th>
                    <th style={{ ...thStyle, width: "9%" }}>المقاس</th>
                    <th style={{ ...thStyle, width: "18%", textAlign: "right" }}>العتاد</th>
                    <th style={{ ...thStyle, width: "11%" }}>التاريخ</th>
                    <th style={{ ...thStyle, width: "11%" }}>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        style={{
                          ...tdBase,
                          textAlign: "center",
                          padding: "24px",
                          color: "#64748b",
                          fontWeight: "700",
                        }}
                      >
                        لا توجد حقائب مرقمة مطابقة لمعايير البحث المحددة
                      </td>
                    </tr>
                  ) : (
                    pageRows.map((row, idx) => {
                      const rowNum = pageStartIdx + idx + 1;
                      const isDelivered = row.status === "delivered";
                      return (
                        <tr
                          key={row.id}
                          style={{
                            backgroundColor: idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                          }}
                        >
                          <td style={{ ...tdBase, textAlign: "center", fontWeight: "700" }}>
                            {rowNum}
                          </td>
                          <td
                            style={{
                              ...tdBase,
                              textAlign: "center",
                              fontWeight: "900",
                              fontFamily: "monospace",
                              fontSize: "8.5pt",
                              color: "#0f172a",
                            }}
                          >
                            #{row.bagNumber}
                          </td>
                          <td style={{ ...tdBase, fontWeight: "800", textAlign: "right" }}>
                            {row.playerName}
                          </td>
                          <td style={{ ...tdBase, textAlign: "center", fontWeight: "700" }}>
                            {row.category}
                          </td>
                          <td style={{ ...tdBase, textAlign: "center", fontWeight: "700" }}>
                            {row.uniformSize}
                          </td>
                          <td style={{ ...tdBase, textAlign: "right", fontSize: "6.8pt" }}>
                            {row.items || "—"}
                          </td>
                          <td style={{ ...tdBase, textAlign: "center", fontSize: "7pt" }}>
                            {row.date || "—"}
                          </td>
                          <td style={{ ...tdBase, textAlign: "center" }}>
                            <span
                              style={{
                                display: "inline-block",
                                padding: "1px 6px",
                                borderRadius: "4px",
                                fontSize: "6.8pt",
                                fontWeight: "800",
                                backgroundColor: isDelivered ? "#ecfdf5" : "#eff6ff",
                                color: isDelivered ? "#059669" : "#2563eb",
                                border: `1px solid ${isDelivered ? "#a7f3d0" : "#bfdbfe"}`,
                              }}
                            >
                              {row.statusLabel}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>

              {/* Unreserved / Available Bag Numbers at the bottom of the last page in Red, arranged horizontally */}
              {isLastPage && (
                <div
                  style={{
                    marginTop: "10px",
                    padding: "7px 10px",
                    border: "1.5px solid #fecaca",
                    backgroundColor: "#fef2f2",
                    borderRadius: "6px",
                  }}
                >
                  <div
                    style={{
                      fontSize: "8pt",
                      fontWeight: "900",
                      color: "#b91c1c",
                      marginBottom: "5px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span>أرقام الحقائب الغير محجوزة (المتوفرة):</span>
                    <span>العدد: {unreservedNumbers.length}</span>
                  </div>
                  {unreservedNumbers.length === 0 ? (
                    <div style={{ fontSize: "7.5pt", color: "#dc2626", fontWeight: "700" }}>
                      لا توجد أرقام حقائب غير محجوزة ضمن النطاق الحالي.
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "4px 10px",
                        alignItems: "center",
                        color: "#dc2626",
                        fontWeight: "900",
                        fontFamily: "monospace",
                        fontSize: "8.5pt",
                        lineHeight: 1.4,
                      }}
                    >
                      {unreservedNumbers.map((num, idx) => (
                        <span key={num} style={{ whiteSpace: "nowrap" }}>
                          {num}
                          {idx < unreservedNumbers.length - 1 ? " ،" : ""}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              style={{
                marginTop: "10px",
                paddingTop: "6px",
                borderTop: "1px solid #cbd5e1",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: "7.5pt",
                color: "#475569",
                fontWeight: "700",
              }}
            >
              <div>مسؤول العتاد والمستودع: _______________________</div>
              <div>
                صفحة {pageIdx + 1} من {totalPages}
              </div>
              <div>توقيع إدارة الأكاديمية: _______________________</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
