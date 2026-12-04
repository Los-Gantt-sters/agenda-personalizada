// SCRUM-304 (historia SCRUM-302): la imagen de las ayudas de Mi biblioteca se vuelve a firmar desde
// su ruta al pintar la 14. Criterios CA-1, CA-2 y CA-4.
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { PantallaNecesidades } from "../PantallaNecesidades";
import type { AyudaElegida } from "../tipos";

jest.mock("../../lib/supabaseClient", () => ({ supabase: {}, supabaseConfigurado: true }));
const mockFirmar = jest.fn<Promise<string | null>, [string]>();
jest.mock("../../servicios/bibliotecaPictogramasService", () => ({
  firmarRutaPictogramaPropio: (ruta: string) => mockFirmar(ruta),
}));

const MOCHILA: AyudaElegida = {
  id: "propio:m1",
  texto: "Mi mochila",
  imagenUrl: "https://firmada/caducada-1",
  origen: "biblioteca",
  rutaStorage: "tutora/1-mochila.png",
};
const SIN_RUTA: AyudaElegida = {
  id: "propio:viejo",
  texto: "Patio",
  imagenUrl: "https://firmada/vieja",
  origen: "biblioteca",
};
const CASA: AyudaElegida = {
  id: "arasaac:6964",
  texto: "Ir a casa",
  imagenUrl: "https://api.arasaac.org/6964.png",
  origen: "arasaac",
};

function montar(ayudas: AyudaElegida[]) {
  return render(
    <PantallaNecesidades visible ayudas={ayudas} alSolicitar={jest.fn()} alCerrar={jest.fn()} />,
  );
}

const uri = (id: string) => screen.getByTestId(`img-ayuda-${id}`).props.source.uri as string;

describe("Ayudas de Mi biblioteca en la 14 (SCRUM-304)", () => {
  beforeEach(() => mockFirmar.mockReset());

  it("vuelve a firmar desde la ruta la URL guardada (caducada) y enseña la nueva (CA-1, CA-2)", async () => {
    mockFirmar.mockResolvedValue("https://firmada/nueva-1");
    await montar([MOCHILA]);
    await waitFor(() => expect(uri("propio:m1")).toBe("https://firmada/nueva-1"));
    expect(mockFirmar).toHaveBeenCalledWith("tutora/1-mochila.png");
    expect(screen.getByText("Mi mochila")).toBeTruthy();
  });

  it("si no se puede firmar (pictograma borrado), la tarjeta enseña solo el texto y se puede pulsar (CA-4)", async () => {
    mockFirmar.mockResolvedValue(null);
    const alSolicitar = jest.fn();
    render(
      <PantallaNecesidades
        visible
        ayudas={[MOCHILA]}
        alSolicitar={alSolicitar}
        alCerrar={jest.fn()}
        canal="soloPictograma"
      />,
    );
    await waitFor(() => expect(screen.queryByTestId("img-ayuda-propio:m1")).toBeNull());
    expect(screen.getByText("Mi mochila")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("opcion-ayuda-propio:m1"));
    expect(alSolicitar).toHaveBeenCalledWith(MOCHILA);
  });

  it("las de ARASAAC y las de Mi biblioteca sin ruta no se firman", async () => {
    await montar([CASA, SIN_RUTA]);
    expect(uri("arasaac:6964")).toBe("https://api.arasaac.org/6964.png");
    expect(uri("propio:viejo")).toBe("https://firmada/vieja");
    expect(mockFirmar).not.toHaveBeenCalled();
  });

  it("una imagen que falló con la URL vieja se vuelve a intentar con la nueva", async () => {
    let resolver: (url: string) => void = () => {};
    mockFirmar.mockReturnValue(new Promise((r) => (resolver = r)));
    await montar([MOCHILA]);
    // La guardada ha caducado: falla antes de que llegue la firma nueva.
    await fireEvent(screen.getByTestId("img-ayuda-propio:m1"), "error");
    expect(screen.queryByTestId("img-ayuda-propio:m1")).toBeNull();
    await act(async () => resolver("https://firmada/nueva-1"));
    await waitFor(() => expect(uri("propio:m1")).toBe("https://firmada/nueva-1"));
  });
});
