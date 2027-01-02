"use client";

import * as React from "react";

const AskV2AvailabilityContext = React.createContext(false);

export function AskV2AvailabilityProvider({
  available,
  children,
}: {
  available: boolean;
  children: React.ReactNode;
}) {
  return (
    <AskV2AvailabilityContext.Provider value={available}>
      {children}
    </AskV2AvailabilityContext.Provider>
  );
}

export function useAskV2Availability(): boolean {
  return React.useContext(AskV2AvailabilityContext);
}
