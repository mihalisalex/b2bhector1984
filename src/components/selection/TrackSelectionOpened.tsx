"use client";

import { useEffect } from "react";
import { recordSelectionOpenedAction } from "@/lib/selectionActions";

export function TrackSelectionOpened({ id }: { id: string }) {
  useEffect(() => {
    void recordSelectionOpenedAction(id);
  }, [id]);
  return null;
}
