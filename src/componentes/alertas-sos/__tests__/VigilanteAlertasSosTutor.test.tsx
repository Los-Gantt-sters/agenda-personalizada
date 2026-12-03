/**
 * Ventana del aviso SOS al tutor: le salta, además del sonido, cuando un alumno pide ayuda o una
 * urgencia, esté en la pantalla que esté.
 */

import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import {
  detenerAlarmaAcusticaSos,
  emitirAlertaSosPush,
  marcarAlertaSosAtendida,
  obtenerAlertasSosActivas,
  reiniciarAlertasSosDemo,
} from "../../../servicios/alertasSosService";
import * as servicioSonidos from "../../../servicios/sonidos";
import { VigilanteAlertasSosTutor } from "../VigilanteAlertasSosTutor";

const mockPush = jest.fn();
const mockSetParams = jest.fn();
let mockRuta = "/agenda";
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, setParams: mockSetParams }),
  usePathname: () => mockRuta,
}));

let mockRol = "tutor_docente";
jest.mock("../../../sesion", () => ({
  useSesionOpcional: () => ({
    sesion: { user: { id: "tutor-1", role: mockRol, fullName: "Carmen Heredia", email: "" } },
    cargando: false,
    cerrarSesion: jest.fn(),
  }),
}));

jest.spyOn(servicioSonidos, "reproducirSonido").mockImplementation(() => {});

/** Simula que Elena pulsa «Urgencia» en el comedor. */
async function llegaUrgenciaDeElena() {
  await act(async () => {
    emitirAlertaSosPush({
      id: "sos-elena",
      alumnoId: "elena",
      nombreAlumno: "Elena",
      claveNecesidad: "urgencia",
      salaActual: "Comedor",
    });
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRuta = "/agenda";
  mockRol = "tutor_docente";
  reiniciarAlertasSosDemo();
});

afterEach(() => {
  detenerAlarmaAcusticaSos();
});

describe("VigilanteAlertasSosTutor (ventana del aviso SOS)", () => {
  it("no salta con los avisos que ya había y sí con uno nuevo, además del sonido", async () => {
    await render(<VigilanteAlertasSosTutor />);
    expect(screen.queryByTestId("ventana-aviso-sos")).toBeNull();

    await llegaUrgenciaDeElena();

    expect(screen.getByTestId("ventana-aviso-sos")).toBeTruthy();
    expect(screen.getByText("Nuevo aviso")).toBeTruthy();
    expect(screen.getByText("Elena")).toBeTruthy();
    expect(screen.getByTestId("ventana-aviso-sos-urgencia")).toBeTruthy();
    expect(screen.getByText("Ha pulsado: Urgencia · Comedor")).toBeTruthy();
    // La de Alejandro de ejemplo sigue sin leer
    expect(screen.getByText("y 1 aviso más sin leer")).toBeTruthy();
    expect(servicioSonidos.reproducirSonido).toHaveBeenCalledWith("aviso", 1.0);
  });

  it("«Ver alertas» abre la 47: desde otra pantalla, el panel con ?vista=alertas", async () => {
    await render(<VigilanteAlertasSosTutor />);
    await llegaUrgenciaDeElena();

    await fireEvent.press(screen.getByTestId("btn-ventana-aviso-sos-ver"));
    expect(mockPush).toHaveBeenCalledWith("/docente/panel?vista=alertas");
    expect(screen.queryByTestId("ventana-aviso-sos")).toBeNull();
  });

  it("«Ver alertas» en el panel solo cambia la vista", async () => {
    mockRuta = "/docente/panel";
    await render(<VigilanteAlertasSosTutor />);
    await llegaUrgenciaDeElena();

    await fireEvent.press(screen.getByTestId("btn-ventana-aviso-sos-ver"));
    expect(mockSetParams).toHaveBeenCalledWith({ vista: "alertas" });
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("«Marcar atendida» la atiende y cierra la ventana; la equis la cierra sin atenderla", async () => {
    await render(<VigilanteAlertasSosTutor />);
    await llegaUrgenciaDeElena();

    await fireEvent.press(screen.getByTestId("btn-ventana-aviso-sos-atendida"));
    expect(obtenerAlertasSosActivas().find((a) => a.id === "sos-elena")?.atendida).toBe(true);
    expect(screen.queryByTestId("ventana-aviso-sos")).toBeNull();

    await act(async () => {
      emitirAlertaSosPush({
        id: "sos-mario",
        alumnoId: "mario",
        nombreAlumno: "Mario",
        claveNecesidad: "agua",
      });
    });
    expect(screen.getByText("Mario")).toBeTruthy();
    expect(screen.queryByTestId("ventana-aviso-sos-urgencia")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Cerrar el aviso"));
    expect(screen.queryByTestId("ventana-aviso-sos")).toBeNull();
    expect(obtenerAlertasSosActivas().find((a) => a.id === "sos-mario")?.atendida).toBe(false);
  });

  it("se cierra sola si el aviso se atiende en la 47", async () => {
    await render(<VigilanteAlertasSosTutor />);
    await llegaUrgenciaDeElena();
    expect(screen.getByTestId("ventana-aviso-sos")).toBeTruthy();

    await act(async () => {
      marcarAlertaSosAtendida("sos-elena");
    });
    expect(screen.queryByTestId("ventana-aviso-sos")).toBeNull();
  });

  it("a quien no es tutor no le salta", async () => {
    mockRol = "familiar";
    await render(<VigilanteAlertasSosTutor />);
    await llegaUrgenciaDeElena();

    expect(screen.queryByTestId("ventana-aviso-sos")).toBeNull();
  });
});
