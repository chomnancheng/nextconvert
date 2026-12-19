import { createContext, useContext } from "react";

export type AppPage = "reel-stories" | "ai-reels" | "videos" | "settings" | "profile" | "accounts" | "layouts" | "writing-styles" | "admin";
export type SettingsSection = "ai" | "about";

export interface AppNav {
  page: AppPage;
  go: (page: AppPage) => void;
  openSettings: (section?: SettingsSection) => void;
}

export const AppNavContext = createContext<AppNav>({
  page: "reel-stories",
  go: () => {},
  openSettings: () => {},
});

export const useAppNav = () => useContext(AppNavContext);
