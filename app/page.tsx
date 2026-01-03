"use client";

import NextImage from "next/image";
import { useEffect, useMemo, useState } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar, Line } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
);

type MoodEntry = {
  id: string;
  date: string;
  mood: number;
  energy: number;
  stress: number;
  note: string;
};

type RecipeIngredient = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
};

type Recipe = {
  id: string;
  name: string;
  servings: number;
  ingredients: RecipeIngredient[];
};

type PaletteFavorite = {
  id: string;
  colors: string[];
  label: string;
  createdAt: number;
};

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

function safeParse<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

const usePersistentState = <T,>(key: string, initialValue: T) => {
  const [state, setState] = useState<T>(initialValue);

  useEffect(() => {
    const stored = safeParse<T>(
      typeof window !== "undefined" ? localStorage.getItem(key) : null,
      initialValue,
    );
    setState(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem(key, JSON.stringify(state));
    }
  }, [key, state]);

  return [state, setState] as const;
};

function toHex(value: number) {
  return value.toString(16).padStart(2, "0");
}

function extractPaletteFromImage(image: HTMLImageElement, count = 6) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];

  const maxSize = 320;
  const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.floor(image.width * scale));
  canvas.height = Math.max(1, Math.floor(image.height * scale));
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const stride = Math.max(4, Math.floor(data.length / 8000) * 4);
  const buckets = new Map<string, number>();

  for (let i = 0; i < data.length; i += stride) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = `${Math.round(r / 16) * 16},${Math.round(g / 16) * 16},${Math.round(b / 16) * 16}`;
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }

  return [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([key]) => {
      const [r, g, b] = key.split(",").map(Number);
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    });
}

export default function Home() {
  const [moodEntries, setMoodEntries] = usePersistentState<MoodEntry[]>(
    "cu:mood-entries",
    [],
  );
  const [recipes, setRecipes] = usePersistentState<Recipe[]>("cu:recipes", []);
  const [paletteFavorites, setPaletteFavorites] =
    usePersistentState<PaletteFavorite[]>("cu:palettes", []);

  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [targetOverride, setTargetOverride] = useState<number | null>(null);
  const [paletteColors, setPaletteColors] = useState<string[]>([]);
  const [palettePreview, setPalettePreview] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<string>("");
  const [now] = useState(() => Date.now());

  const [moodDraft, setMoodDraft] = useState<MoodEntry>({
    id: "",
    date: new Date().toISOString().slice(0, 10),
    mood: 7,
    energy: 6,
    stress: 3,
    note: "",
  });

  const [recipeDraft, setRecipeDraft] = useState<Recipe>({
    id: "",
    name: "",
    servings: 2,
    ingredients: [
      { id: crypto.randomUUID(), name: "", quantity: 1, unit: "units" },
    ],
  });

  const sortedMoodEntries = useMemo(
    () =>
      [...moodEntries].sort(
        (a, b) =>
          new Date(a.date).getTime() - new Date(b.date).getTime(),
      ),
    [moodEntries],
  );

  const moodInsights = useMemo(() => {
    if (!sortedMoodEntries.length) return null;
    const lastWeek = sortedMoodEntries.filter((entry) => {
      const daysAgo =
        (now - new Date(entry.date).getTime()) / (1000 * 60 * 60 * 24);
      return daysAgo <= 7;
    });
    const average = (values: number[]) =>
      values.reduce((acc, v) => acc + v, 0) / values.length || 0;
    const avgMood = average(sortedMoodEntries.map((e) => e.mood));
    const avgEnergy = average(sortedMoodEntries.map((e) => e.energy));
    const avgStress = average(sortedMoodEntries.map((e) => e.stress));
    const weekMood = average(lastWeek.map((e) => e.mood));
    const recentNotes = sortedMoodEntries
      .slice(-3)
      .map((entry) => entry.note)
      .filter(Boolean);

    return {
      avgMood,
      avgEnergy,
      avgStress,
      weekMood,
      recentNotes,
      totalEntries: sortedMoodEntries.length,
    };
  }, [now, sortedMoodEntries]);

  const moodLineData = useMemo(() => {
    const labels = sortedMoodEntries.map((entry) => formatDate(entry.date));
    return {
      labels,
      datasets: [
        {
          label: "Mood",
          data: sortedMoodEntries.map((entry) => entry.mood),
          borderColor: "#7c3aed",
          backgroundColor: "rgba(124, 58, 237, 0.15)",
          tension: 0.25,
        },
        {
          label: "Energy",
          data: sortedMoodEntries.map((entry) => entry.energy),
          borderColor: "#0ea5e9",
          backgroundColor: "rgba(14, 165, 233, 0.15)",
          tension: 0.25,
        },
      ],
    };
  }, [sortedMoodEntries]);

  const stressBarData = useMemo(() => {
    const labels = sortedMoodEntries.map((entry) => formatDate(entry.date));
    return {
      labels,
      datasets: [
        {
          label: "Stress",
          data: sortedMoodEntries.map((entry) => entry.stress),
          backgroundColor: "rgba(244, 114, 182, 0.65)",
        },
      ],
    };
  }, [sortedMoodEntries]);

  const activeRecipe = useMemo(() => {
    const targetId = selectedRecipeId ?? recipes[0]?.id ?? null;
    return targetId
      ? recipes.find((recipe) => recipe.id === targetId) ?? null
      : null;
  }, [recipes, selectedRecipeId]);

  const targetServings = targetOverride ?? activeRecipe?.servings ?? 0;

  const scaledIngredients = useMemo(() => {
    if (!activeRecipe || !targetServings) return [];
    const factor =
      targetServings > 0
        ? Number((targetServings / activeRecipe.servings).toFixed(2))
        : 0;
    return activeRecipe.ingredients.map((ingredient) => ({
      ...ingredient,
      quantity: Number((ingredient.quantity * factor).toFixed(2)),
    }));
  }, [activeRecipe, targetServings]);

  const shoppingList = useMemo(() => {
    const totals = new Map<string, { name: string; unit: string; quantity: number }>();
    recipes.forEach((recipe) => {
      recipe.ingredients.forEach((ingredient) => {
        const key = `${ingredient.name.toLowerCase()}|${ingredient.unit}`;
        const existing = totals.get(key);
        if (existing) {
          totals.set(key, {
            ...existing,
            quantity: Number((existing.quantity + ingredient.quantity).toFixed(2)),
          });
        } else {
          totals.set(key, {
            name: ingredient.name,
            unit: ingredient.unit,
            quantity: ingredient.quantity,
          });
        }
      });
    });
    return Array.from(totals.values());
  }, [recipes]);

  const handleAddMood = () => {
    if (!moodDraft.date) return;
    const entry: MoodEntry = {
      ...moodDraft,
      id: crypto.randomUUID(),
      mood: Math.min(10, Math.max(1, moodDraft.mood)),
      energy: Math.min(10, Math.max(1, moodDraft.energy)),
      stress: Math.min(10, Math.max(0, moodDraft.stress)),
    };
    setMoodEntries((prev) => [...prev, entry]);
    setMoodDraft((prev) => ({
      ...prev,
      note: "",
      date: new Date().toISOString().slice(0, 10),
    }));
  };

  const handleRecipeIngredientChange = (
    ingredientId: string,
    key: keyof RecipeIngredient,
    value: string,
  ) => {
    setRecipeDraft((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((ing) =>
        ing.id === ingredientId
          ? {
              ...ing,
              [key]:
                key === "quantity" ? Number(value) || 0 : value,
            }
          : ing,
      ),
    }));
  };

  const addIngredientRow = () => {
    setRecipeDraft((prev) => ({
      ...prev,
      ingredients: [
        ...prev.ingredients,
        { id: crypto.randomUUID(), name: "", quantity: 1, unit: "units" },
      ],
    }));
  };

  const removeIngredientRow = (ingredientId: string) => {
    setRecipeDraft((prev) => ({
      ...prev,
      ingredients: prev.ingredients.filter((ing) => ing.id !== ingredientId),
    }));
  };

  const handleSaveRecipe = () => {
    if (!recipeDraft.name.trim() || recipeDraft.servings <= 0) return;
    const cleanedIngredients = recipeDraft.ingredients.filter(
      (ing) => ing.name.trim() && ing.quantity > 0,
    );
    if (!cleanedIngredients.length) return;

    const recipe: Recipe = {
      ...recipeDraft,
      id: crypto.randomUUID(),
      ingredients: cleanedIngredients,
    };
    setRecipes((prev) => [recipe, ...prev]);
    setSelectedRecipeId(recipe.id);
    setTargetOverride(recipe.servings);
    setRecipeDraft({
      id: "",
      name: "",
      servings: 2,
      ingredients: [
        { id: crypto.randomUUID(), name: "", quantity: 1, unit: "units" },
      ],
    });
  };

  const handlePaletteUpload = (file: File) => {
    const url = URL.createObjectURL(file);
    const image = new window.Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const colors = extractPaletteFromImage(image);
      setPaletteColors(colors);
      setPalettePreview(url);
    };
    image.onerror = () => URL.revokeObjectURL(url);
    image.src = url;
  };

  const savePalette = () => {
    if (!paletteColors.length) return;
    const favorite: PaletteFavorite = {
      id: crypto.randomUUID(),
      colors: paletteColors,
      label: `Palette ${paletteFavorites.length + 1}`,
      createdAt: Date.now(),
    };
    setPaletteFavorites((prev) => [favorite, ...prev].slice(0, 12));
  };

  const copyVariables = async (format: "css" | "sass") => {
    if (!paletteColors.length) return;
    const text =
      format === "css"
        ? `:root {\n${paletteColors
            .map((color, idx) => `  --color-${idx + 1}: ${color};`)
            .join("\n")}\n}`
        : paletteColors
            .map((color, idx) => `$color-${idx + 1}: ${color};`)
            .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus(format === "css" ? "CSS variables copied" : "SASS variables copied");
      setTimeout(() => setCopyStatus(""), 1800);
    } catch (error) {
      console.error("Copy failed", error);
    }
  };

  const paletteSwatch = (colors: string[]) =>
    colors.map((color, idx) => (
      <div
        key={`${color}-${idx}`}
        className="flex items-center justify-between rounded-lg border border-zinc-100 bg-white/70 px-3 py-2 text-sm shadow-sm"
      >
        <span className="flex items-center gap-2">
          <span
            className="h-6 w-6 rounded-md border"
            style={{ backgroundColor: color }}
          />
          <span className="font-medium text-zinc-800">{color}</span>
        </span>
        <span className="text-xs text-zinc-500">
          {color.replace("#", "").toUpperCase()}
        </span>
      </div>
    ));

  return (
    <div className="min-h-screen px-4 py-12 text-zinc-900 sm:px-10 lg:px-16">
      <header className="mx-auto max-w-6xl space-y-4 pb-8">
        <p className="inline-flex items-center rounded-full bg-white/80 px-4 py-1 text-xs font-semibold uppercase tracking-wide text-violet-700 shadow-sm ring-1 ring-violet-100">
          Creative Utilities · Next.js
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-4xl font-semibold tracking-tight text-zinc-900 sm:text-5xl">
              Mood, Meals, and Colors in one place
          </h1>
            <p className="mt-3 max-w-3xl text-lg text-zinc-600">
              Log how you feel, remix recipes with smart shopping lists, and build palettes straight from images. Everything stays on your device.
            </p>
          </div>
          <div className="rounded-2xl bg-white/80 px-4 py-3 text-sm text-zinc-700 shadow-sm ring-1 ring-zinc-100">
            <div className="flex items-center gap-3">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_0_6px_rgba(16,185,129,0.25)]" />
              <div>
                <div className="font-semibold">Data stays local</div>
                <div className="text-xs text-zinc-500">
                  Uses browser storage only · no accounts needed
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-8 pb-16">
        <section className="grid gap-6 rounded-3xl border border-zinc-100 bg-white/80 p-6 shadow-lg shadow-zinc-200/60 backdrop-blur-sm lg:grid-cols-3">
          <div className="lg:col-span-1">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-zinc-900">
                Mood Journal Analyzer
              </h2>
              <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
                Daily check-in
              </span>
            </div>
            <p className="mt-2 text-sm text-zinc-600">
              Track mood, energy, and stress with quick sliders, add notes, and see patterns in charts and insights.
            </p>

            <div className="mt-4 space-y-4 rounded-2xl border border-zinc-100 bg-white/70 p-4 shadow-sm">
              <label className="block text-sm font-medium text-zinc-700">
                Date
                <input
                  type="date"
                  value={moodDraft.date}
                  onChange={(e) =>
                    setMoodDraft((prev) => ({ ...prev, date: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none ring-0 transition focus:border-violet-400"
                />
              </label>

              <label className="block text-sm font-medium text-zinc-700">
                Mood ({moodDraft.mood}/10)
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={moodDraft.mood}
                  onChange={(e) =>
                    setMoodDraft((prev) => ({
                      ...prev,
                      mood: Number(e.target.value),
                    }))
                  }
                  className="mt-2 w-full accent-violet-500"
                />
              </label>

              <label className="block text-sm font-medium text-zinc-700">
                Energy ({moodDraft.energy}/10)
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={moodDraft.energy}
                  onChange={(e) =>
                    setMoodDraft((prev) => ({
                      ...prev,
                      energy: Number(e.target.value),
                    }))
                  }
                  className="mt-2 w-full accent-sky-500"
                />
              </label>

              <label className="block text-sm font-medium text-zinc-700">
                Stress ({moodDraft.stress}/10)
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={moodDraft.stress}
                  onChange={(e) =>
                    setMoodDraft((prev) => ({
                      ...prev,
                      stress: Number(e.target.value),
                    }))
                  }
                  className="mt-2 w-full accent-rose-400"
                />
              </label>

              <label className="block text-sm font-medium text-zinc-700">
                Notes
                <textarea
                  value={moodDraft.note}
                  onChange={(e) =>
                    setMoodDraft((prev) => ({ ...prev, note: e.target.value }))
                  }
                  placeholder="What influenced your mood today?"
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-violet-400"
                  rows={3}
                />
              </label>

              <button
                onClick={handleAddMood}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
              >
                Save Mood Entry
              </button>
            </div>

            {moodInsights && (
              <div className="mt-4 grid gap-3 rounded-2xl border border-zinc-100 bg-white/70 p-4 shadow-sm sm:grid-cols-2">
                <div>
                  <div className="text-sm text-zinc-500">Avg mood</div>
                  <div className="text-2xl font-semibold text-violet-700">
                    {moodInsights.avgMood.toFixed(1)}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-zinc-500">Last 7 days</div>
                  <div className="text-2xl font-semibold text-emerald-600">
                    {moodInsights.weekMood.toFixed(1)}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-zinc-500">Energy</div>
                  <div className="text-lg font-semibold text-sky-600">
                    {moodInsights.avgEnergy.toFixed(1)}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-zinc-500">Stress</div>
                  <div className="text-lg font-semibold text-rose-500">
                    {moodInsights.avgStress.toFixed(1)}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-2">
            <div className="rounded-2xl border border-zinc-100 bg-white/70 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-800">
                  Trends
                </h3>
                <span className="text-xs text-zinc-500">
                  {sortedMoodEntries.length} entries
                </span>
              </div>
              {sortedMoodEntries.length ? (
                <div className="mt-4 grid gap-6 lg:grid-cols-2">
                  <div className="rounded-xl border border-zinc-100 bg-white p-3 shadow-inner">
                    <Line
                      data={moodLineData}
                      options={{
                        responsive: true,
                        plugins: {
                          legend: { display: true },
                        },
                        scales: {
                          y: { min: 0, max: 10, ticks: { stepSize: 2 } },
                        },
                      }}
                    />
                  </div>
                  <div className="rounded-xl border border-zinc-100 bg-white p-3 shadow-inner">
                    <Bar
                      data={stressBarData}
                      options={{
                        responsive: true,
                        plugins: {
                          legend: { display: true },
                        },
                        scales: {
                          y: { min: 0, max: 10, ticks: { stepSize: 2 } },
                        },
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-zinc-200 bg-white/70 p-8 text-center text-sm text-zinc-500">
                  Add a mood entry to see charts and insights.
                </div>
              )}

              {moodInsights && moodInsights.recentNotes.length > 0 && (
                <div className="mt-4 rounded-xl border border-zinc-100 bg-gradient-to-r from-indigo-50 via-white to-emerald-50 p-4 text-sm text-zinc-700">
                  <div className="mb-2 font-semibold text-zinc-800">
                    Recent notes
                  </div>
                  <ul className="space-y-2">
                    {moodInsights.recentNotes.map((note, idx) => (
                      <li
                        key={idx}
                        className="rounded-lg bg-white/80 px-3 py-2 shadow-sm"
                      >
                        {note}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="grid gap-6 rounded-3xl border border-zinc-100 bg-white/80 p-6 shadow-lg shadow-zinc-200/60 backdrop-blur-sm lg:grid-cols-2">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-zinc-900">
                Recipe Mixer
              </h2>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                Scale & shop
              </span>
            </div>
            <p className="mt-2 text-sm text-zinc-600">
              Save your recipes, scale servings instantly, and auto-generate shopping lists.
            </p>

            <div className="mt-4 space-y-3 rounded-2xl border border-zinc-100 bg-white/70 p-4 shadow-sm">
              <label className="block text-sm font-medium text-zinc-700">
                Recipe name
                <input
                  type="text"
                  value={recipeDraft.name}
                  onChange={(e) =>
                    setRecipeDraft((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="e.g., Lemon Garlic Pasta"
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-emerald-400"
                />
              </label>

              <label className="block text-sm font-medium text-zinc-700">
                Servings
                <input
                  type="number"
                  min={1}
                  value={recipeDraft.servings}
                  onChange={(e) =>
                    setRecipeDraft((prev) => ({
                      ...prev,
                      servings: Number(e.target.value),
                    }))
                  }
                  className="mt-1 w-28 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-emerald-400"
                />
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm font-medium text-zinc-700">
                  <span>Ingredients</span>
                  <button
                    onClick={addIngredientRow}
                    className="text-emerald-600 hover:text-emerald-700"
                  >
                    + Add line
                  </button>
                </div>
                <div className="space-y-2">
                  {recipeDraft.ingredients.map((ingredient) => (
                    <div
                      key={ingredient.id}
                      className="grid grid-cols-12 gap-2 rounded-lg border border-zinc-100 bg-white px-3 py-2 shadow-sm"
                    >
                      <input
                        type="text"
                        placeholder="Ingredient"
                        value={ingredient.name}
                        onChange={(e) =>
                          handleRecipeIngredientChange(
                            ingredient.id,
                            "name",
                            e.target.value,
                          )
                        }
                        className="col-span-5 rounded-md border border-zinc-200 px-2 py-1 text-sm outline-none transition focus:border-emerald-400"
                      />
                      <input
                        type="number"
                        min={0}
                        value={ingredient.quantity}
                        onChange={(e) =>
                          handleRecipeIngredientChange(
                            ingredient.id,
                            "quantity",
                            e.target.value,
                          )
                        }
                        className="col-span-3 rounded-md border border-zinc-200 px-2 py-1 text-sm outline-none transition focus:border-emerald-400"
                      />
                      <input
                        type="text"
                        placeholder="Unit"
                        value={ingredient.unit}
                        onChange={(e) =>
                          handleRecipeIngredientChange(
                            ingredient.id,
                            "unit",
                            e.target.value,
                          )
                        }
                        className="col-span-3 rounded-md border border-zinc-200 px-2 py-1 text-sm outline-none transition focus:border-emerald-400"
                      />
                      <button
                        onClick={() => removeIngredientRow(ingredient.id)}
                        className="col-span-1 text-xs text-rose-500 hover:text-rose-600"
                        aria-label="Remove ingredient"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={handleSaveRecipe}
                className="mt-1 w-full rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                Save Recipe
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-zinc-100 bg-white/70 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-800">
                  Saved recipes
                </h3>
                <span className="text-xs text-zinc-500">
                  {recipes.length || "No"} saved
                </span>
              </div>
              {recipes.length ? (
                <div className="mt-3 space-y-2">
                  {recipes.map((recipe) => (
                    <button
                      key={recipe.id}
                      onClick={() => {
                        setSelectedRecipeId(recipe.id);
                        setTargetOverride(recipe.servings);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition ${
                        selectedRecipeId === recipe.id
                          ? "border-emerald-200 bg-emerald-50"
                          : "border-zinc-100 bg-white hover:border-emerald-100"
                      }`}
                    >
                      <div>
                        <div className="font-medium text-zinc-800">
                          {recipe.name}
                        </div>
                        <div className="text-xs text-zinc-500">
                          {recipe.ingredients.length} items · {recipe.servings} servings
                        </div>
                      </div>
                      <span className="text-xs text-emerald-600">Select</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mt-3 rounded-lg border border-dashed border-zinc-200 bg-white/70 p-4 text-sm text-zinc-500">
                  Save your first recipe to start mixing.
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-zinc-100 bg-white/70 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-800">
                  Scale servings
                </h3>
                {activeRecipe && (
                  <span className="text-xs text-zinc-500">
                    Base: {activeRecipe.servings} servings
                  </span>
                )}
              </div>

              {activeRecipe ? (
                <>
                  <div className="mt-3 flex items-center gap-3">
                    <input
                      type="range"
                      min={1}
                      max={12}
                      value={targetServings}
                      onChange={(e) => setTargetOverride(Number(e.target.value))}
                      className="flex-1 accent-emerald-500"
                    />
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={targetServings}
                      onChange={(e) => setTargetOverride(Number(e.target.value))}
                      className="w-20 rounded-lg border border-zinc-200 px-3 py-1 text-sm outline-none transition focus:border-emerald-400"
                    />
                  </div>
                  <div className="mt-3 rounded-lg border border-zinc-100 bg-white px-3 py-2 text-xs text-zinc-500">
                    Adjusted for <span className="font-semibold text-emerald-600">{targetServings}</span>{" "}
                    servings — factor{" "}
                    <span className="font-semibold text-emerald-600">
                      {activeRecipe.servings
                        ? (targetServings / activeRecipe.servings).toFixed(2)
                        : "0"}
                    </span>
                  </div>
                  <div className="mt-4 space-y-2">
                    {scaledIngredients.map((ingredient) => (
                      <div
                        key={ingredient.id}
                        className="flex items-center justify-between rounded-lg border border-zinc-100 bg-white px-3 py-2 text-sm shadow-sm"
                      >
                        <span className="text-zinc-800">{ingredient.name}</span>
                        <span className="font-semibold text-emerald-700">
                          {ingredient.quantity} {ingredient.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="mt-3 rounded-lg border border-dashed border-zinc-200 bg-white/70 p-4 text-sm text-zinc-500">
                  Select a recipe to scale ingredients.
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-zinc-100 bg-white/70 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-800">
                  Shopping list (all recipes)
                </h3>
                <span className="text-xs text-zinc-500">
                  Auto-summed quantities
                </span>
              </div>
              {shoppingList.length ? (
                <div className="mt-3 space-y-2">
                  {shoppingList.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-zinc-100 bg-white px-3 py-2 text-sm shadow-sm"
                    >
                      <span className="text-zinc-800">{item.name}</span>
                      <span className="font-semibold text-emerald-700">
                        {item.quantity} {item.unit}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-3 rounded-lg border border-dashed border-zinc-200 bg-white/70 p-4 text-sm text-zinc-500">
                  Add recipes to build a combined shopping list.
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-zinc-100 bg-white/80 p-6 shadow-lg shadow-zinc-200/60 backdrop-blur-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-zinc-900">
                Color Palette Builder
              </h2>
              <p className="text-sm text-zinc-600">
                Drop an image, extract a palette, save favorites, and copy CSS/SASS variables.
              </p>
            </div>
            {copyStatus && (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                {copyStatus}
              </span>
            )}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-dashed border-zinc-200 bg-white/60 p-4 shadow-inner">
              <label className="group relative flex h-72 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-zinc-100 bg-white text-center text-sm text-zinc-600 transition hover:border-violet-200 hover:bg-violet-50/50">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      handlePaletteUpload(file);
                    }
                  }}
                />
                {palettePreview ? (
                  <>
                    <NextImage
                      src={palettePreview}
                      alt="Palette preview"
                      fill
                      sizes="(max-width: 1024px) 100vw, 33vw"
                      unoptimized
                      className="object-contain"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/10 opacity-0 transition group-hover:opacity-100" />
                    <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-violet-700 shadow">
                      Change image
                    </span>
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-3 px-4">
                    <span className="text-lg font-semibold text-violet-700">
                      Upload image
                    </span>
                    <span>PNG, JPG, WEBP supported</span>
                  </div>
                )}
              </label>
              <p className="mt-2 text-xs text-zinc-500">
                Preview image used only in your browser.
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-100 bg-white/70 p-4 shadow-sm lg:col-span-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-800">
                  Extracted palette
                </h3>
                <div className="flex gap-2">
                  <button
                    onClick={() => copyVariables("css")}
                    className="rounded-lg border border-zinc-200 px-3 py-1 text-xs font-semibold text-violet-700 transition hover:border-violet-200 hover:bg-violet-50"
                  >
                    Copy CSS
                  </button>
                  <button
                    onClick={() => copyVariables("sass")}
                    className="rounded-lg border border-zinc-200 px-3 py-1 text-xs font-semibold text-violet-700 transition hover:border-violet-200 hover:bg-violet-50"
                  >
                    Copy SASS
                  </button>
                  <button
                    onClick={savePalette}
                    className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-700"
                  >
                    Save palette
                  </button>
                </div>
              </div>

              {paletteColors.length ? (
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {paletteSwatch(paletteColors)}
                </div>
              ) : (
                <div className="mt-3 rounded-lg border border-dashed border-zinc-200 bg-white/70 p-6 text-center text-sm text-zinc-500">
                  Upload an image to extract up to 6 colors.
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-zinc-100 bg-white/70 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-800">
                Favorite palettes
              </h3>
              <span className="text-xs text-zinc-500">
                {paletteFavorites.length} saved
              </span>
            </div>
            {paletteFavorites.length ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {paletteFavorites.map((palette) => (
                  <div
                    key={palette.id}
                    className="space-y-2 rounded-xl border border-zinc-100 bg-white px-3 py-3 shadow-sm transition hover:border-violet-200"
                  >
                    <div className="flex items-center justify-between text-sm font-semibold text-zinc-800">
                      <span>{palette.label}</span>
                      <button
                        className="text-xs text-violet-600"
                        onClick={() => setPaletteColors(palette.colors)}
                      >
                        Load
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {palette.colors.map((color) => (
                        <div
                          key={color}
                          className="h-12 rounded-lg border border-zinc-100 shadow-inner"
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {new Date(palette.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-3 rounded-lg border border-dashed border-zinc-200 bg-white/70 p-6 text-center text-sm text-zinc-500">
                Save a palette to keep it handy.
              </div>
            )}
        </div>
        </section>
      </main>
    </div>
  );
}
