import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  return (
    <main
      style={{
        width: "min(100%, 430px)",
        minHeight: "100vh",
        margin: "0 auto",
        padding:
          "calc(env(safe-area-inset-top, 0px) + 16px) 20px calc(env(safe-area-inset-bottom, 0px) + 28px)",
      }}
    >
      <section
        style={{
          border: "1px solid #e2e8f0",
          borderRadius: 28,
          background: "#ffffff",
          boxShadow: "0 12px 30px rgba(15, 23, 42, 0.08)",
          padding: 20,
        }}
      >
        <p
          style={{
            margin: 0,
            color: "#94a3b8",
            textTransform: "uppercase",
            letterSpacing: "0.12em",
            fontSize: 14,
            fontWeight: 800,
          }}
        >
          Read-only links
        </p>
        <h1
          style={{
            margin: "14px 0 0",
            color: "#0f172a",
            fontSize: "clamp(2.4rem, 8vw, 3.2rem)",
            lineHeight: 0.98,
            letterSpacing: "-0.05em",
            fontWeight: 800,
          }}
        >
          Shared projects and tasks open here.
        </h1>
        <p
          style={{
            margin: "16px 0 0",
            color: "#64748b",
            fontSize: 18,
            lineHeight: 1.55,
          }}
        >
          Use a share link generated from the KompleteFlow app to open the read-only
          project board or task detail page.
        </p>
      </section>
    </main>
  );
}
