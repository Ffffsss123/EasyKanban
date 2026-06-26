/// <reference types="vite/client" />

import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import type { ReactNode } from "react";

import { appBodyStyle } from "../components/share-view";
import { WebI18nProvider } from "../lib/i18n";
import { resolveDocumentApiBaseUrl } from "../lib/runtime-config";
import "../styles/globals.css";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "referrer", content: "no-referrer" },
      { title: "KompleteFlow Shares" },
      {
        name: "description",
        content: "Read-only KompleteFlow project and task shares",
      },
    ],
    links: [
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  component: RootComponent,
});

function RootComponent() {
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  );
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  const apiBaseUrl =
    typeof window === "undefined"
      ? resolveDocumentApiBaseUrl()
      : window.__KOMPLETEFLOW_API_BASE_URL__;

  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="app-body" style={appBodyStyle}>
        {apiBaseUrl === undefined ? null : (
          <script
            dangerouslySetInnerHTML={{
              __html: `window.__KOMPLETEFLOW_API_BASE_URL__=${JSON.stringify(apiBaseUrl)};`,
            }}
          />
        )}
        <WebI18nProvider>{children}</WebI18nProvider>
        <Scripts />
      </body>
    </html>
  );
}
