"use client";

import { Button } from "@/components/ui/button";
import { Download, Upload, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface JsonImportExportProps<T> {
  data: T[];
  onImport: (records: T[], mode: "merge" | "replace") => void;
  onReset: () => void;
  exportFilename: string;
  label: string;
}

export function JsonImportExport<T extends Record<string, any>>({
  data,
  onImport,
  onReset,
  exportFilename,
  label,
}: JsonImportExportProps<T>) {
  // P1-12: the old confirm() dialog mapped "Cancel" to "Replace all"
  // (destructive). Replaced with an explicit 3-choice AlertDialog.
  const [pendingRecords, setPendingRecords] = useState<T[] | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  function handleExport() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFilename;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${data.length} records to ${exportFilename}`);
  }

  function handleImportClick() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!Array.isArray(parsed)) {
          toast.error("Invalid format — expected a JSON array");
          return;
        }
        // P1-12: open an explicit choice dialog instead of confirm()
        setPendingRecords(parsed);
      } catch (err) {
        toast.error("Failed to parse JSON file");
      }
    };
    input.click();
  }

  function applyImport(mode: "merge" | "replace") {
    if (pendingRecords) {
      onImport(pendingRecords, mode);
      toast.success(`Imported ${pendingRecords.length} records (${mode})`);
    }
    setPendingRecords(null);
  }

  return (
    <>
      <div className="flex items-center gap-1.5">
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={handleExport}>
          <Download className="w-3.5 h-3.5 mr-1" /> Export JSON
        </Button>
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={handleImportClick}>
          <Upload className="w-3.5 h-3.5 mr-1" /> Import JSON
        </Button>
        <Button variant="outline" size="sm" className="h-8 text-xs hover:text-rose-600" onClick={() => setResetOpen(true)}>
          <RotateCcw className="w-3.5 h-3.5 mr-1" /> Reset
        </Button>
      </div>

      {/* P1-12: explicit Merge/Replace/Cancel dialog */}
      <AlertDialog open={pendingRecords !== null} onOpenChange={(o) => { if (!o) setPendingRecords(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Import {pendingRecords?.length ?? 0} {label} records?</AlertDialogTitle>
            <AlertDialogDescription>
              Choose how to apply the imported data. <strong>Merge</strong> adds/updates records alongside existing ones. <strong>Replace</strong> wipes all current overrides first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col-reverse sm:flex-row gap-2">
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => applyImport("replace")} className="bg-rose-600 hover:bg-rose-700">
              Replace all
            </AlertDialogAction>
            <AlertDialogAction onClick={() => applyImport("merge")} className="bg-emerald-600 hover:bg-emerald-700">
              Merge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* P1-12: reset confirmation */}
      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset all {label} overrides?</AlertDialogTitle>
            <AlertDialogDescription>
              This restores the default {label} data and discards all your edits. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { onReset(); setResetOpen(false); }} className="bg-rose-600 hover:bg-rose-700">
              Reset
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
