// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { useViewerZone, ViewerTimeZoneProvider } from "./useViewerZone";

afterEach(cleanup);

function Probe(): React.ReactNode {
  const zone = useViewerZone();
  return <span data-testid="zone">{zone ?? "none"}</span>;
}

it("offers São Paulo during server rendering when nothing is stored", () => {
  expect(renderToStaticMarkup(<Probe />)).toBe('<span data-testid="zone">America/Sao_Paulo</span>');
});

it("uses a stored zone during server rendering, so both sides agree", () => {
  const markup = renderToStaticMarkup(
    <ViewerTimeZoneProvider value="Europe/Rome">
      <Probe />
    </ViewerTimeZoneProvider>,
  );
  expect(markup).toBe('<span data-testid="zone">Europe/Rome</span>');
});

it("keeps São Paulo once mounted, whatever the browser zone", () => {
  render(<Probe />);
  expect(screen.getByTestId("zone")).toHaveTextContent("America/Sao_Paulo");
});

it("prefers the stored zone over the browser zone", () => {
  render(
    <ViewerTimeZoneProvider value="Asia/Tokyo">
      <Probe />
    </ViewerTimeZoneProvider>,
  );
  expect(screen.getByTestId("zone")).toHaveTextContent("Asia/Tokyo");
});

it("falls back deterministically for a stored zone the platform does not know", () => {
  render(
    <ViewerTimeZoneProvider value="Mars/Olympus_Mons">
      <Probe />
    </ViewerTimeZoneProvider>,
  );
  expect(screen.getByTestId("zone")).toHaveTextContent("America/Sao_Paulo");
});

it("treats an empty stored value as absent", () => {
  render(
    <ViewerTimeZoneProvider value="">
      <Probe />
    </ViewerTimeZoneProvider>,
  );
  expect(screen.getByTestId("zone")).toHaveTextContent("America/Sao_Paulo");
});
