"use client";

import * as React from "react";
import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileSpreadsheet, Download, Trash2, Plus, CalendarPlus, X, Info } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";

const STORAGE_KEY = "extraescolares-actividades";

type ExtraescolarRecord = {
  id: string;
  name: string;
  group: string;
  term: string;
  categories: string[];
  departments: string[];
  dates: string[];
  notes: string;
  createdAt: string;
};

type CountMode = "actividades" | "grupos";

type FormState = {
  name: string;
  groups: string[];
  term: string;
  categories: string[];
  departments: string[];
  dates: string[];
  notes: string;
};

const groupOptions = [
  "1ºA",
  "1ºB",
  "2ºESO",
  "3ºA",
  "3ºB",
  "4ºA",
  "4ºB",
  "Alumnado de varios grupos",
];

const categoryOptions = [
  "Convivencia e benestar emocional",
  "Coñecemento e disfrute na natureza",
  "Deportiva e hábitos saudables",
  "Posta en valor da lingua e cultura galega",
  "Igualdade, diversidade e inclusión",
  "Fomento da lectura e competencia lingüística",
  "Competencia dixital e uso responsable das TRIC",
  "Artística e creativa",
  "Solidariedade, participación social e voluntariado",
  "Innovación educativa e ciencia cidadá",
];

const departmentOptions = [
  "EF",
  "Música",
  "EPVA",
  "Francés",
  "Orientación",
  "Inglés",
  "LC",
  "LG",
  "TEC",
  "Mat",
  "BiXe",
  "Rel",
  "XeH",
];

const termOptions = ["1º", "2º", "3º"];

const courseOptions = ["1º", "2º", "3º", "4º"];

const colorPalette = [
  "#0EA5E9",
  "#F97316",
  "#14B8A6",
  "#F43F5E",
  "#8B5CF6",
  "#84CC16",
  "#EC4899",
  "#6366F1",
  "#F59E0B",
  "#10B981",
];

function normalizeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[|,]/)
      .map((part) => part.trim())
      .filter(Boolean);
  }
  return [];
}

function splitGroups(groupString: string): string[] {
  return groupString
    .replace(/\s+[ey]\s+/gi, ",")
    .replace(/[\/;+]/g, ",")
    .split(",")
    .map((fragment) => fragment.trim())
    .filter(Boolean);
}

function coursesInGroupString(groupString: string): Set<string> {
  const courses = new Set<string>();
  const fragments = splitGroups(groupString);
  for (const fragment of fragments) {
    const normalized = fragment.trim();
    const match = normalized.match(/^(\d+º)/);
    if (match) {
      courses.add(match[1]);
    } else if (normalized.toLowerCase().includes("alumnado de varios grupos")) {
      if (courses.size === 0) {
        courseOptions.forEach((course) => courses.add(course));
      }
    }
  }
  return courses;
}

function courseOf(groupString: string): string {
  const courses = Array.from(coursesInGroupString(groupString));
  if (courses.length === 0) {
    return "";
  }
  if (courses.length === 1) {
    return courses[0];
  }
  return "Mixto";
}

function formatGroupList(groups: string[]): string {
  return groups.join(", ");
}

function createEmptyFormState(): FormState {
  return {
    name: "",
    groups: [],
    term: "1º",
    categories: [],
    departments: [],
    dates: [],
    notes: "",
  };
}

function generateId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `act_${crypto.randomUUID()}`;
  }
  return `act_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function downloadFile(content: string, filename: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type CategoryStat = {
  name: string;
  value: number;
  fill: string;
};

const sanitizeHtml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const legendNumberFormatter = (value: number) =>
  Number.isInteger(value) ? value.toString() : value.toFixed(2);

const totalValueLabel = (mode: CountMode) =>
  mode === "grupos" ? "grupos (ponderado)" : "actividades (ponderado)";

const filtersMatch = (
  record: ExtraescolarRecord,
  selectedGroups: string[],
  selectedCourses: string[],
  selectedTerm: string,
  selectedCategories: string[]
) => {
  if (selectedGroups.length > 0) {
    const recordGroups = splitGroups(record.group);
    const hasGroup = recordGroups.some((group) => selectedGroups.includes(group));
    if (!hasGroup) return false;
  }
  if (selectedCourses.length > 0) {
    const recordCourses = Array.from(coursesInGroupString(record.group));
    const hasCourse = recordCourses.some((course) => selectedCourses.includes(course));
    if (!hasCourse) return false;
  }
  if (selectedTerm && record.term !== selectedTerm) {
    return false;
  }
  if (selectedCategories.length > 0) {
    const hasCategory = record.categories.some((category) => selectedCategories.includes(category));
    if (!hasCategory) return false;
  }
  return true;
};

const runSelfTests = () => {
  console.assert(courseOf("1ºA") === "1º", "courseOf 1ºA");
  console.assert(courseOf("3ºB") === "3º", "courseOf 3ºB");
  console.assert(courseOf("1ºA, 2ºESO") === "Mixto", "courseOf mixto");
  console.assert(splitGroups("1ºA e 1ºB").length === 2, "splitGroups e");
  console.assert(splitGroups("1ºA/1ºB;2ºESO").length === 3, "splitGroups separators");
};

const tableHeaderClass = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500";
const tableCellClass = "px-3 py-2 align-top text-sm text-slate-700";

const formLabelClass = "text-sm font-medium text-slate-700";
const sectionTitleClass = "text-base font-semibold text-slate-700";

const chipClass =
  "inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700 border border-sky-200";

const tabContentClass = "space-y-6";

const headerButtonClass = "flex items-center gap-2";

const defaultCountMode: CountMode = "actividades";

const donutInnerRadius = 70;
const donutOuterRadius = 110;

const ChartTooltip = ({ active, payload }: { active?: boolean; payload?: any[] }) => {
  if (!active || !payload || payload.length === 0) return null;
  const { name, value, percent } = payload[0];
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow">
      <div className="font-semibold text-slate-700">{name}</div>
      <div className="text-slate-600">Valor: {legendNumberFormatter(value)}</div>
      <div className="text-slate-600">{Math.round(percent * 100)}%</div>
    </div>
  );
};

const ChartCenter = ({ total, mode }: { total: number; mode: CountMode }) => (
  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
    <div className="text-2xl font-semibold text-slate-700">{legendNumberFormatter(total)}</div>
    <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{totalValueLabel(mode)}</div>
  </div>
);

const LegendList = ({
  data,
  total,
}: {
  data: CategoryStat[];
  total: number;
}) => (
  <div className="mt-6 space-y-2">
    {data.map((item) => {
      const percentage = total > 0 ? (item.value / total) * 100 : 0;
      return (
        <div key={item.name} className="flex items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: item.fill }} />
            <span className="text-slate-700">{item.name}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-600">
            <span>{legendNumberFormatter(item.value)}</span>
            <span className="text-xs text-slate-400">{percentage.toFixed(0)}%</span>
          </div>
        </div>
      );
    })}
  </div>
);

const SummaryList = ({ data, total }: { data: CategoryStat[]; total: number }) => (
  <div className="space-y-3">
    {data.map((item) => {
      const percentage = total > 0 ? (item.value / total) * 100 : 0;
      return (
        <div
          key={item.name}
          className="flex items-center justify-between rounded-lg border border-slate-100 bg-white/60 px-4 py-3 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.fill }} />
            <span className="text-sm font-medium text-slate-700">{item.name}</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Badge variant="secondary">{legendNumberFormatter(item.value)}</Badge>
            <span className="text-xs text-slate-500">{percentage.toFixed(0)}%</span>
          </div>
        </div>
      );
    })}
  </div>
);

const MultiSelectGrid = ({
  options,
  selected,
  onChange,
  columns = 2,
}: {
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  columns?: number;
}) => (
  <div className={`grid gap-2`} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
    {options.map((option) => {
      const isActive = selected.includes(option);
      return (
        <label
          key={option}
          className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm transition hover:border-sky-300 hover:bg-sky-50 ${
            isActive ? "border-sky-400 bg-sky-50 text-sky-700" : "border-slate-200 text-slate-600"
          }`}
        >
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => {
              if (event.target.checked) {
                onChange([...selected, option]);
              } else {
                onChange(selected.filter((value) => value !== option));
              }
            }}
            className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
          />
          <span>{option}</span>
        </label>
      );
    })}
  </div>
);

const MultiSelectChips = ({
  options,
  selected,
  onChange,
}: {
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}) => (
  <div className="flex flex-wrap gap-2">
    {options.map((option) => {
      const isActive = selected.includes(option);
      return (
        <button
          key={option}
          type="button"
          onClick={() => {
            onChange(
              isActive ? selected.filter((value) => value !== option) : [...selected, option]
            );
          }}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
            isActive
              ? "border-sky-400 bg-sky-50 text-sky-700"
              : "border-slate-200 text-slate-600 hover:border-sky-300 hover:bg-sky-50"
          }`}
        >
          {option}
        </button>
      );
    })}
  </div>
);

const DateChip = ({ date, onRemove }: { date: string; onRemove: () => void }) => (
  <span className={chipClass}>
    <CalendarPlus className="h-3.5 w-3.5" />
    <span>{formatDate(date)}</span>
    <button type="button" onClick={onRemove} className="text-sky-500 hover:text-sky-700">
      <X className="h-3 w-3" />
    </button>
  </span>
);

const EmptyState = () => (
  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 py-12 text-center text-sm text-slate-500">
    Non hai actividades rexistradas polo momento.
  </div>
);

const InfoBanner = () => (
  <div className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
    <Info className="h-4 w-4" />
    <span>
      A información gárdase no navegador empregando localStorage. Exporta en CSV ou JSON para compartir cos
      equipos.
    </span>
  </div>
);

const App: React.FC = () => {
  const [formState, setFormState] = useState<FormState>(createEmptyFormState);
  const [records, setRecords] = useState<ExtraescolarRecord[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [dateInput, setDateInput] = useState("");
  const [filterGroups, setFilterGroups] = useState<string[]>([]);
  const [filterCourses, setFilterCourses] = useState<string[]>([]);
  const [filterTerm, setFilterTerm] = useState<string>("");
  const [filterCategories, setFilterCategories] = useState<string[]>([]);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [countMode, setCountMode] = useState<CountMode>(defaultCountMode);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        try {
          const parsed = JSON.parse(stored) as ExtraescolarRecord[];
          setRecords(parsed);
        } catch (error) {
          console.error("Erro cargando datos:", error);
        }
      }
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  }, [records, hydrated]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      (window as any).__runExtraescolaresTests = () => {
        runSelfTests();
        console.info("Probas de utilidades executadas");
      };
      runSelfTests();
    }
  }, []);

  const filteredRecords = useMemo(() => {
    return records.filter((record) =>
      filtersMatch(record, filterGroups, filterCourses, filterTerm, filterCategories)
    );
  }, [records, filterGroups, filterCourses, filterTerm, filterCategories]);

  const statsByCategory = useMemo(() => {
    const totals = new Map<string, number>();
    for (const category of categoryOptions) {
      totals.set(category, 0);
    }
    for (const record of filteredRecords) {
      const baseWeight = countMode === "actividades" ? 1 : splitGroups(record.group).length || 1;
      const categoryCount = Math.max(1, record.categories.length);
      const distributedWeight = baseWeight / categoryCount;
      for (const category of record.categories) {
        if (!totals.has(category)) {
          totals.set(category, 0);
        }
        totals.set(category, (totals.get(category) ?? 0) + distributedWeight);
      }
    }
    return categoryOptions.map((category, index) => ({
      name: category,
      value: Number((totals.get(category) ?? 0).toFixed(4)),
      fill: colorPalette[index % colorPalette.length],
    }));
  }, [filteredRecords, countMode]);

  const statsTotal = useMemo(() => statsByCategory.reduce((sum, item) => sum + item.value, 0), [
    statsByCategory,
  ]);

  const handleDateAdd = () => {
    if (!dateInput) return;
    if (formState.dates.includes(dateInput)) return;
    setFormState((prev) => ({ ...prev, dates: [...prev.dates, dateInput] }));
    setDateInput("");
  };

  const handleRecordSave = () => {
    const trimmedName = formState.name.trim();
    if (!trimmedName) {
      setValidationError("O nome da actividade é obrigatorio");
      return;
    }
    if (formState.groups.length === 0) {
      setValidationError("Selecciona polo menos un grupo");
      return;
    }
    if (formState.categories.length === 0) {
      setValidationError("Selecciona polo menos unha categoría");
      return;
    }
    const newRecord: ExtraescolarRecord = {
      id: generateId(),
      name: trimmedName,
      group: formatGroupList(formState.groups),
      term: formState.term,
      categories: [...formState.categories],
      departments: [...formState.departments],
      dates: [...formState.dates],
      notes: formState.notes.trim(),
      createdAt: new Date().toISOString(),
    };
    setRecords((prev) => [...prev, newRecord]);
    setFormState(createEmptyFormState());
    setDateInput("");
    setValidationError(null);
  };

  const handleFormReset = () => {
    setFormState(createEmptyFormState());
    setDateInput("");
    setValidationError(null);
  };

  const handleDeleteRecord = (id: string) => {
    setRecords((prev) => prev.filter((record) => record.id !== id));
  };

  const handleClearFilters = () => {
    setFilterGroups([]);
    setFilterCourses([]);
    setFilterTerm("");
    setFilterCategories([]);
  };

  const handleExportCsv = () => {
    const header = [
      "id",
      "nome",
      "grupo",
      "curso",
      "trimestre",
      "datas",
      "departamentos",
      "categorías",
      "notas",
      "data_registro",
    ];
    const rows = records.map((record) => [
      record.id,
      record.name,
      record.group,
      courseOf(record.group),
      record.term,
      record.dates.join("|") || "",
      record.departments.join("|") || "",
      record.categories.join("|") || "",
      record.notes,
      record.createdAt,
    ]);
    const csv = [
      header.map((cell) => JSON.stringify(cell)).join(","),
      ...rows.map((row) => row.map((cell) => JSON.stringify(cell ?? "")).join(",")),
    ].join("\n");
    downloadFile(csv, "extraescolares.csv", "text/csv;charset=utf-8");
  };

  const handleExportJson = () => {
    const json = JSON.stringify(records, null, 2);
    downloadFile(json, "extraescolares.json", "application/json;charset=utf-8");
  };

  const handleImportJson = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        throw new Error("Formato incorrecto");
      }
      const normalized: ExtraescolarRecord[] = parsed.map((item) => ({
        id: String(item.id ?? generateId()),
        name: String(item.name ?? item.nome ?? ""),
        group: String(item.group ?? item.grupo ?? ""),
        term: String(item.term ?? item.trimestre ?? ""),
        categories: normalizeStringArray(item.categories ?? item["categorías"] ?? []),
        departments: normalizeStringArray(item.departments ?? item["departamentos"] ?? []),
        dates: normalizeStringArray(item.dates ?? item["datas"] ?? []),
        notes: String(item.notes ?? item["notas"] ?? ""),
        createdAt: String(item.createdAt ?? item["data_registro"] ?? new Date().toISOString()),
      }));
      setRecords(normalized);
      handleClearFilters();
    } catch (error) {
      console.error("Erro importando JSON", error);
      alert("Produciuse un erro ao importar o ficheiro JSON");
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleGenerateReport = () => {
    const total = statsTotal;
    const rows = statsByCategory
      .map((item) => {
        const percentage = total > 0 ? ((item.value / total) * 100).toFixed(0) : "0";
        return `
          <tr>
            <td class="px-3 py-2 text-left text-sm">${sanitizeHtml(item.name)}</td>
            <td class="px-3 py-2 text-right text-sm">${legendNumberFormatter(item.value)}</td>
            <td class="px-3 py-2 text-right text-sm">${percentage}%</td>
          </tr>`;
      })
      .join("");

    const detailRows = filteredRecords
      .map((record) => {
        const safeDates = record.dates.map((date) => sanitizeHtml(formatDate(date))).join(", ");
        const safeCategories = record.categories.map(sanitizeHtml).join(", ");
        const safeDepartments = record.departments.map(sanitizeHtml).join(", ");
        return `
          <tr>
            <td class="px-3 py-2 align-top text-sm">${sanitizeHtml(record.name)}</td>
            <td class="px-3 py-2 align-top text-sm">${safeDates}</td>
            <td class="px-3 py-2 align-top text-sm">${sanitizeHtml(record.group)}</td>
            <td class="px-3 py-2 align-top text-sm">${sanitizeHtml(courseOf(record.group))}</td>
            <td class="px-3 py-2 align-top text-sm">${sanitizeHtml(record.term)}</td>
            <td class="px-3 py-2 align-top text-sm">${safeDepartments}</td>
            <td class="px-3 py-2 align-top text-sm">${safeCategories}</td>
            <td class="px-3 py-2 align-top text-sm">${sanitizeHtml(record.notes)}</td>
          </tr>`;
      })
      .join("");

    const reportHtml = `<!DOCTYPE html>
<html lang="gl">
  <head>
    <meta charset="utf-8" />
    <title>Informe de actividades extraescolares</title>
    <style>
      :root {
        color-scheme: light;
      }
      body {
        font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        margin: 0;
        padding: 32px;
        background: #f8fafc;
        color: #0f172a;
      }
      h1, h2, h3 {
        margin: 0;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 16px;
        background: white;
      }
      th, td {
        border: 1px solid #e2e8f0;
      }
      th {
        background: #e0f2fe;
        text-transform: uppercase;
        font-size: 12px;
        letter-spacing: 0.05em;
      }
      td {
        font-size: 14px;
      }
      .header {
        text-align: center;
        margin-bottom: 32px;
      }
      .header p {
        margin: 4px 0;
        font-size: 14px;
        letter-spacing: 0.08em;
      }
      .print-button {
        display: inline-block;
        margin-bottom: 24px;
        padding: 8px 16px;
        border-radius: 8px;
        background: #0284c7;
        color: white;
        text-decoration: none;
        font-size: 14px;
      }
      .section {
        margin-bottom: 32px;
        background: white;
        padding: 16px;
        border-radius: 12px;
        box-shadow: 0 10px 25px -15px rgba(15, 23, 42, 0.25);
      }
    </style>
  </head>
  <body>
    <button class="print-button" onclick="window.print()">Imprimir / PDF</button>
    <div class="header">
      <p><strong>IES DE COTOBADE</strong></p>
      <p>DEPARTAMENTO DE EXTRAESCOLARES</p>
      <p>Informe xeral de actividades</p>
      <p>Modo: ${sanitizeHtml(countMode === "grupos" ? "grupos" : "actividades")}</p>
    </div>
    <div class="section">
      <h2>Resumo por categoría</h2>
      <table>
        <thead>
          <tr>
            <th class="px-3 py-2 text-left">Categoría</th>
            <th class="px-3 py-2 text-right">Valor</th>
            <th class="px-3 py-2 text-right">Porcentaxe</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>
    <div class="section">
      <h2>Detalle de actividades</h2>
      <table>
        <thead>
          <tr>
            <th class="px-3 py-2 text-left">Actividade</th>
            <th class="px-3 py-2 text-left">Datas</th>
            <th class="px-3 py-2 text-left">Grupos</th>
            <th class="px-3 py-2 text-left">Curso(s)</th>
            <th class="px-3 py-2 text-left">Trimestre</th>
            <th class="px-3 py-2 text-left">Depart.</th>
            <th class="px-3 py-2 text-left">Categorías</th>
            <th class="px-3 py-2 text-left">Descrición</th>
          </tr>
        </thead>
        <tbody>
          ${detailRows}
        </tbody>
      </table>
    </div>
    <script>
      window.addEventListener('load', () => {
        setTimeout(() => window.print(), 500);
      });
    </script>
  </body>
</html>`;

    const reportWindow = window.open("", "_blank");
    reportWindow?.document.write(reportHtml);
    reportWindow?.document.close();
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto w-full max-w-7xl px-6 py-10">
        <header className="flex flex-col gap-4 pb-8 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold text-slate-800">Actividades extraescolares</h1>
            <p className="text-sm text-slate-500">IES de Cotobade · Rexistro e análise</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={handleExportCsv} className={headerButtonClass}>
              <FileSpreadsheet className="h-4 w-4" /> CSV
            </Button>
            <Button variant="outline" onClick={handleExportJson} className={headerButtonClass}>
              <Download className="h-4 w-4" /> JSON
            </Button>
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:border-sky-300 hover:text-sky-700">
              Importar
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleImportJson}
              />
            </label>
          </div>
        </header>

        <InfoBanner />

        <Tabs defaultValue="rexistro" className="mt-8">
          <TabsList>
            <TabsTrigger value="rexistro">Rexistro</TabsTrigger>
            <TabsTrigger value="analise">Análise</TabsTrigger>
          </TabsList>

          <TabsContent value="rexistro" className={tabContentClass}>
            <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle>Engadir actividade</CardTitle>
                  <CardDescription>Cubre os campos para gardar unha nova actividade</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <label className={formLabelClass} htmlFor="activity-name">
                      Nome da actividade
                    </label>
                    <Input
                      id="activity-name"
                      value={formState.name}
                      onChange={(event) => setFormState((prev) => ({ ...prev, name: event.target.value }))}
                      placeholder="Visita ao museo, Semana cultural..."
                    />
                  </div>

                  <div className="space-y-3">
                    <div className={sectionTitleClass}>Grupos participantes</div>
                    <MultiSelectGrid
                      options={groupOptions}
                      selected={formState.groups}
                      onChange={(groups) => setFormState((prev) => ({ ...prev, groups }))}
                      columns={2}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <label className={formLabelClass}>Trimestre</label>
                      <Select
                        value={formState.term}
                        onChange={(event) => setFormState((prev) => ({ ...prev, term: event.target.value }))}
                      >
                        {termOptions.map((term) => (
                          <option key={term} value={term}>
                            {term}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <label className={formLabelClass}>Departamentos implicados</label>
                      <MultiSelectChips
                        options={departmentOptions}
                        selected={formState.departments}
                        onChange={(departments) => setFormState((prev) => ({ ...prev, departments }))}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className={formLabelClass}>Categorías</label>
                    <MultiSelectChips
                      options={categoryOptions}
                      selected={formState.categories}
                      onChange={(categories) => setFormState((prev) => ({ ...prev, categories }))}
                    />
                  </div>

                  <div className="space-y-3">
                    <div className={formLabelClass}>Datas</div>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                      <Input
                        type="date"
                        value={dateInput}
                        max="2100-12-31"
                        onChange={(event) => setDateInput(event.target.value)}
                        className="sm:max-w-[200px]"
                      />
                      <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={handleDateAdd}>
                        <Plus className="mr-2 h-4 w-4" /> Engadir data
                      </Button>
                    </div>
                    {formState.dates.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {formState.dates.map((date) => (
                          <DateChip
                            key={date}
                            date={date}
                            onRemove={() =>
                              setFormState((prev) => ({
                                ...prev,
                                dates: prev.dates.filter((value) => value !== date),
                              }))
                            }
                          />
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">Engade tantas datas como necesites.</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className={formLabelClass} htmlFor="notes">
                      Notas ou descrición
                    </label>
                    <Textarea
                      id="notes"
                      rows={4}
                      value={formState.notes}
                      onChange={(event) => setFormState((prev) => ({ ...prev, notes: event.target.value }))}
                      placeholder="Detalles, obxectivos, observacións..."
                    />
                  </div>

                  {validationError && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-600">
                      {validationError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="button" onClick={handleRecordSave}>
                      Gardar
                    </Button>
                    <Button type="button" variant="secondary" onClick={handleFormReset}>
                      Limpar
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle>Filtros</CardTitle>
                  <CardDescription>Aplica filtros para analizar tendencias</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-3">
                    <div className={sectionTitleClass}>Grupos</div>
                    <MultiSelectGrid
                      options={groupOptions}
                      selected={filterGroups}
                      onChange={setFilterGroups}
                      columns={1}
                    />
                  </div>

                  <div className="space-y-3">
                    <div className={sectionTitleClass}>Cursos</div>
                    <MultiSelectChips options={courseOptions} selected={filterCourses} onChange={setFilterCourses} />
                  </div>

                  <div className="space-y-2">
                    <div className={sectionTitleClass}>Trimestre</div>
                    <Select value={filterTerm} onChange={(event) => setFilterTerm(event.target.value)}>
                      <option value="">Todos</option>
                      {termOptions.map((term) => (
                        <option key={term} value={term}>
                          {term}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <div className={sectionTitleClass}>Categorías</div>
                    <MultiSelectChips
                      options={categoryOptions}
                      selected={filterCategories}
                      onChange={setFilterCategories}
                    />
                  </div>

                  <Button type="button" variant="outline" className="w-full" onClick={handleClearFilters}>
                    Borrar selección
                  </Button>
                </CardContent>
              </Card>
            </div>

            <Card className="shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Rexistro de actividades</CardTitle>
                  <CardDescription>Listado completo das actividades gardadas</CardDescription>
                </div>
                <Badge variant="secondary" className="text-sm">
                  {records.length} rexistros
                </Badge>
              </CardHeader>
              <CardContent>
                {records.length === 0 ? (
                  <EmptyState />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className={tableHeaderClass}>Actividade</th>
                          <th className={tableHeaderClass}>Grupo</th>
                          <th className={tableHeaderClass}>Curso</th>
                          <th className={tableHeaderClass}>Trimestre</th>
                          <th className={tableHeaderClass}>Datas</th>
                          <th className={tableHeaderClass}>Depart.</th>
                          <th className={tableHeaderClass}>Categorías</th>
                          <th className={tableHeaderClass}>Notas</th>
                          <th className={tableHeaderClass}>Accións</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {records.map((record) => (
                          <tr key={record.id} className="hover:bg-slate-50/60">
                            <td className={tableCellClass}>
                              <div className="font-medium text-slate-800">{record.name}</div>
                              <div className="text-xs text-slate-400">
                                Rexistrado o {formatDate(record.createdAt)}
                              </div>
                            </td>
                            <td className={tableCellClass}>{record.group}</td>
                            <td className={tableCellClass}>{courseOf(record.group)}</td>
                            <td className={tableCellClass}>{record.term}</td>
                            <td className={tableCellClass}>
                              <div className="flex flex-col gap-1">
                                {record.dates.map((date) => (
                                  <span key={date}>{formatDate(date)}</span>
                                ))}
                              </div>
                            </td>
                            <td className={tableCellClass}>
                              <div className="flex flex-wrap gap-1">
                                {record.departments.map((department) => (
                                  <Badge key={department} variant="secondary">
                                    {department}
                                  </Badge>
                                ))}
                              </div>
                            </td>
                            <td className={tableCellClass}>
                              <div className="flex flex-wrap gap-1">
                                {record.categories.map((category) => (
                                  <Badge key={category}>{category}</Badge>
                                ))}
                              </div>
                            </td>
                            <td className={tableCellClass}>
                              <span className="whitespace-pre-wrap text-xs text-slate-500">{record.notes}</span>
                            </td>
                            <td className={tableCellClass}>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-red-600 hover:text-red-700"
                                onClick={() => handleDeleteRecord(record.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {records.length > 0 && (
                  <div className="mt-6 flex justify-end">
                    <Button variant="destructive" onClick={() => setClearDialogOpen(true)} className="flex items-center gap-2">
                      <Trash2 className="h-4 w-4" /> Borrar todos os rexistros
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="analise" className={tabContentClass}>
            <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
              <Card className="shadow-sm">
                <CardHeader className="flex flex-row items-start justify-between">
                  <div>
                    <CardTitle>Rosca por categoría</CardTitle>
                    <CardDescription>Distribución ponderada segundo os filtros activos</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select
                      value={countMode}
                      onChange={(event) => setCountMode(event.target.value as CountMode)}
                      className="w-36"
                    >
                      <option value="actividades">actividades</option>
                      <option value="grupos">grupos</option>
                    </Select>
                    <Button variant="outline" size="sm" onClick={handleGenerateReport}>
                      Informe
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-6 lg:grid-cols-[1fr_220px]">
                    <div className="relative">
                      <div className="h-[320px]">
                        <ResponsiveContainer>
                          <PieChart>
                            <Pie
                              data={statsByCategory}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={donutInnerRadius}
                              outerRadius={donutOuterRadius}
                              paddingAngle={2}
                            >
                              {statsByCategory.map((entry) => (
                                <Cell key={entry.name} fill={entry.fill} />
                              ))}
                            </Pie>
                            <Tooltip content={<ChartTooltip />} />
                          </PieChart>
                        </ResponsiveContainer>
                        <ChartCenter total={statsTotal} mode={countMode} />
                      </div>
                    </div>
                    <div>
                      <LegendList data={statsByCategory} total={statsTotal} />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle>Resumo</CardTitle>
                  <CardDescription>Valores por categoría co modo seleccionado</CardDescription>
                </CardHeader>
                <CardContent>
                  <SummaryList data={statsByCategory} total={statsTotal} />
                </CardContent>
              </Card>
            </div>

            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle>Actividades filtradas</CardTitle>
                <CardDescription>Aplicando os filtros definidos na pestana de Rexistro</CardDescription>
              </CardHeader>
              <CardContent>
                {filteredRecords.length === 0 ? (
                  <EmptyState />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className={tableHeaderClass}>Actividade</th>
                          <th className={tableHeaderClass}>Datas</th>
                          <th className={tableHeaderClass}>Grupos</th>
                          <th className={tableHeaderClass}>Curso(s)</th>
                          <th className={tableHeaderClass}>Trimestre</th>
                          <th className={tableHeaderClass}>Depart.</th>
                          <th className={tableHeaderClass}>Categorías</th>
                          <th className={tableHeaderClass}>Descrición</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {filteredRecords.map((record) => (
                          <tr key={record.id} className="hover:bg-slate-50/60">
                            <td className={tableCellClass}>{record.name}</td>
                            <td className={tableCellClass}>
                              <div className="flex flex-col gap-1">
                                {record.dates.map((date) => (
                                  <span key={date}>{formatDate(date)}</span>
                                ))}
                              </div>
                            </td>
                            <td className={tableCellClass}>{record.group}</td>
                            <td className={tableCellClass}>{courseOf(record.group)}</td>
                            <td className={tableCellClass}>{record.term}</td>
                            <td className={tableCellClass}>
                              <div className="flex flex-wrap gap-1">
                                {record.departments.map((department) => (
                                  <Badge key={department} variant="secondary">
                                    {department}
                                  </Badge>
                                ))}
                              </div>
                            </td>
                            <td className={tableCellClass}>
                              <div className="flex flex-wrap gap-1">
                                {record.categories.map((category) => (
                                  <Badge key={category}>{category}</Badge>
                                ))}
                              </div>
                            </td>
                            <td className={tableCellClass}>
                              <span className="whitespace-pre-wrap text-xs text-slate-500">{record.notes}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar borrado</DialogTitle>
            <DialogDescription>
              Esta acción eliminará todos os rexistros gardados. Non se poderá desfacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setClearDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setRecords([]);
                setClearDialogOpen(false);
              }}
            >
              Borrar todo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default App;
