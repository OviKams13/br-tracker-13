"use client";

/** In every page the server renders: the copy on the device follows it. */
import { useEffect } from "react";
import { serverRendered } from "./store";

export function ServerData({ stamp }: { stamp: number }) {
  useEffect(() => {
    serverRendered();
  }, [stamp]);
  return null;
}
