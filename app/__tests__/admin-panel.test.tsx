import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";

import PanelAdministracion from "../admin/index";
import { limpiarMultimediaHuerfana } from "../../src/servicios/pasosService";
import { listarUsuariosPanel, type DatosPanel } from "../../src/servicios/usuariosPanelService";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
}));

jest.mock("../../src/servicios/usuariosPanelService", () => ({
  ...jest.requireActual("../../src/servicios/usuariosPanelService"),
  listarUsuariosPanel: jest.fn(),
}));

// HU-10: al abrir el panel se borran las fotos y vídeos de tareas que ya no existen.
jest.mock("../../src/servicios/pasosService", () => ({
  limpiarMultimediaHuerfana: jest.fn(async () => 0),
}));

const mockListar = listarUsuariosPanel as jest.Mock;

const DATOS: DatosPanel = {
  cursos: ["2026-2027", "2025-2026"],
  aulas: ["Clase Triángulo", "Clase Círculo"],
  usuarios: [
    {
      id: "e1",
      nombre: "Alejandro Pérez",
      rol: "estudiante",
      cursos: ["2026-2027"],
      aulas: ["Clase Triángulo"],
      tutor: "Carmen Ruiz",
      familia: "Familia García",
      menu: "normal",
    },
    {
      id: "e2",
      nombre: "Miriam Núñez",
      rol: "estudiante",
      cursos: ["2025-2026"],
      aulas: ["Clase Círculo"],
      menu: "sin_gluten",
    },
    {
      id: "t1",
      nombre: "Carmen Ruiz",
      rol: "tutor",
      email: "carmen.ruiz@purisima.es",
      cursos: ["2026-2027"],
      aulas: ["Clase Triángulo"],
    },
  ],
};

describe("PanelAdministracion - pantalla 48", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockListar.mockResolvedValue({ success: true, data: DATOS });
  });

  it("enseña los tres accesos y la lista de usuarios con sus vínculos", async () => {
    await render(<PanelAdministracion />);

    expect(await screen.findByText("Alejandro Pérez")).toBeTruthy();
    expect(screen.getByText("1. Aulas y Clases")).toBeTruthy();
    expect(screen.getByText("2. Menús y Alergias")).toBeTruthy();
    expect(screen.getByText("3. Nuevo Usuario / Perfil")).toBeTruthy();
    expect(screen.getByText("Clase Triángulo · Tutor: Carmen Ruiz · Familia García")).toBeTruthy();
    expect(screen.getByText("Menú Normal")).toBeTruthy();
    expect(screen.getByText("Todos (3)")).toBeTruthy();
  });

  it("al abrirse borra del almacenamiento los archivos de tareas borradas (HU-10)", async () => {
    await render(<PanelAdministracion />);
    await screen.findByText("Alejandro Pérez");
    expect(limpiarMultimediaHuerfana).toHaveBeenCalledTimes(1);
  });

  it("«Aulas y Clases» y «Menús y Alergias» abren sus pantallas", async () => {
    const user = userEvent.setup();
    await render(<PanelAdministracion />);
    await screen.findByText("Alejandro Pérez");

    await user.press(screen.getByTestId("acceso-aulas"));
    expect(mockPush).toHaveBeenCalledWith("/admin/aulas");
    await user.press(screen.getByTestId("acceso-menus"));
    expect(mockPush).toHaveBeenCalledWith("/admin/menus");
  });

  it("«Nuevo Usuario / Perfil» abre la 50b", async () => {
    const user = userEvent.setup();
    await render(<PanelAdministracion />);
    await screen.findByText("Alejandro Pérez");

    await user.press(screen.getByTestId("acceso-nuevo-usuario"));
    expect(mockPush).toHaveBeenCalledWith("/admin/usuario");
  });

  it("el filtro de curso sale de los cursos que existen", async () => {
    const user = userEvent.setup();
    await render(<PanelAdministracion />);
    await screen.findByText("Alejandro Pérez");

    await user.press(screen.getByRole("button", { name: "Solo el curso 2025-2026" }));
    expect(screen.queryByText("Alejandro Pérez")).toBeNull();
    expect(screen.getByText("Miriam Núñez")).toBeTruthy();
  });

  it("sin cursos creados solo sale «Todos»", async () => {
    mockListar.mockResolvedValue({ success: true, data: { ...DATOS, cursos: [] } });
    await render(<PanelAdministracion />);
    await screen.findByText("Alejandro Pérez");

    expect(screen.getByRole("button", { name: "Mostrar todos los cursos" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Solo el curso/ })).toBeNull();
  });

  it("filtra por rol y por aula", async () => {
    const user = userEvent.setup();
    await render(<PanelAdministracion />);
    await screen.findByText("Alejandro Pérez");

    await user.press(screen.getByRole("button", { name: "Solo tutores" }));
    expect(screen.queryByText("Alejandro Pérez")).toBeNull();
    expect(screen.getByText("carmen.ruiz@purisima.es")).toBeTruthy();

    await user.press(screen.getByRole("button", { name: "Mostrar todos los roles" }));
    await user.press(screen.getByRole("button", { name: "Solo el aula Clase Círculo" }));
    expect(screen.getByText("Miriam Núñez")).toBeTruthy();
    expect(screen.queryByText("Alejandro Pérez")).toBeNull();
  });

  it("busca por nombre, correo, aula o dieta", async () => {
    await render(<PanelAdministracion />);
    await screen.findByText("Alejandro Pérez");

    await fireEvent.changeText(screen.getByTestId("buscar-usuario"), "gluten");
    expect(screen.getByText("Miriam Núñez")).toBeTruthy();
    expect(screen.queryByText("Alejandro Pérez")).toBeNull();

    await fireEvent.changeText(screen.getByTestId("buscar-usuario"), "zzz");
    expect(screen.getByText("Ningún usuario coincide con la búsqueda.")).toBeTruthy();
  });

  it("«Editar» abre la ficha 50b con esa persona y su rol", async () => {
    const user = userEvent.setup();
    await render(<PanelAdministracion />);
    await screen.findByText("Alejandro Pérez");

    await user.press(screen.getByTestId("editar-e1"));
    expect(mockPush).toHaveBeenCalledWith("/admin/usuario?id=e1&rol=estudiante");
    await user.press(screen.getByTestId("editar-t1"));
    expect(mockPush).toHaveBeenCalledWith("/admin/usuario?id=t1&rol=tutor");
  });

  it("el de un especialista no está disponible y los inactivos salen marcados", async () => {
    mockListar.mockResolvedValue({
      success: true,
      data: {
        ...DATOS,
        usuarios: [
          { id: "s1", nombre: "Cocina", rol: "especialista", cursos: [], aulas: [] },
          { id: "e9", nombre: "Hugo", rol: "estudiante", cursos: [], aulas: [], activo: false },
        ],
      },
    });
    const user = userEvent.setup();
    await render(<PanelAdministracion />);
    await screen.findByText("Cocina");

    await user.press(screen.getByTestId("editar-s1"));
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByText("Hugo · Inactivo")).toBeTruthy();
  });

  it("avisa y deja reintentar si no cargan los usuarios", async () => {
    mockListar.mockResolvedValueOnce({ success: false, error: "sin red" });
    const user = userEvent.setup();
    await render(<PanelAdministracion />);

    expect(await screen.findByText(/No se han podido cargar los usuarios/)).toBeTruthy();
    await user.press(screen.getByLabelText("Reintentar la carga"));
    expect(await screen.findByText("Alejandro Pérez")).toBeTruthy();
  });
});
