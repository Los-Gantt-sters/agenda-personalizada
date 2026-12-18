import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";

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

async function abrirUsuarios(user: ReturnType<typeof userEvent.setup>) {
  await render(<PanelAdministracion />);
  await user.press(await screen.findByTestId("acceso-usuarios"));
  await screen.findByText("Alejandro Pérez");
}

describe("PanelAdministracion - pantalla 48", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockListar.mockResolvedValue({ success: true, data: DATOS });
  });

  it("enseña primero el panel con cuatro tarjetas pulsables y abre los usuarios al tocar su tarjeta", async () => {
    const user = userEvent.setup();
    await render(<PanelAdministracion />);

    expect(await screen.findByTestId("pantalla-48-panel-admin")).toBeTruthy();
    expect(screen.getByText("Usuarios y perfiles")).toBeTruthy();
    expect(screen.getByText("Aulas y Clases")).toBeTruthy();
    expect(screen.getByText("Menús y Alergias")).toBeTruthy();
    expect(screen.getByText("Nuevo Usuario / Perfil")).toBeTruthy();
    expect(await screen.findByText("3 usuarios")).toBeTruthy();
    expect(screen.queryByText("Alejandro Pérez")).toBeNull();

    await user.press(screen.getByTestId("acceso-usuarios"));
    expect(await screen.findByText("Alejandro Pérez")).toBeTruthy();
    expect(screen.getByText("Clase Triángulo · Tutor: Carmen Ruiz · Familia García")).toBeTruthy();
    expect(screen.getByText("Menú Normal")).toBeTruthy();
    expect(screen.getByText("Todos (3)")).toBeTruthy();

    await user.press(screen.getByTestId("btn-barra-atras"));
    expect(await screen.findByTestId("pantalla-48-panel-admin")).toBeTruthy();
  });

  it("al abrirse borra del almacenamiento los archivos de tareas borradas (HU-10)", async () => {
    await render(<PanelAdministracion />);
    await screen.findByText("3 usuarios");
    expect(limpiarMultimediaHuerfana).toHaveBeenCalledTimes(1);
  });

  it("«Aulas y Clases», «Menús y Alergias» y «Nuevo Usuario / Perfil» abren sus pantallas", async () => {
    const user = userEvent.setup();
    await render(<PanelAdministracion />);
    await screen.findByTestId("pantalla-48-panel-admin");

    await user.press(screen.getByTestId("acceso-aulas"));
    expect(mockPush).toHaveBeenCalledWith("/admin/aulas");
    await user.press(screen.getByTestId("acceso-menus"));
    expect(mockPush).toHaveBeenCalledWith("/admin/menus");
    await user.press(screen.getByTestId("acceso-nuevo-usuario"));
    expect(mockPush).toHaveBeenCalledWith("/admin/usuario");
  });

  it("el filtro de curso sale de los cursos que existen", async () => {
    const user = userEvent.setup();
    await abrirUsuarios(user);

    await user.press(screen.getByTestId("mas-cursos"));
    await user.press(
      within(screen.getByTestId("lista-cursos")).getByRole("button", {
        name: "Solo el curso 2025-2026",
      }),
    );
    expect(screen.queryByText("Alejandro Pérez")).toBeNull();
    expect(screen.getByText("Miriam Núñez")).toBeTruthy();
  });

  it("«+N más» abre la lista completa y lo elegido pasa al primer sitio y cierra la lista", async () => {
    const user = userEvent.setup();
    await abrirUsuarios(user);

    expect(screen.getByRole("button", { name: "Solo el curso 2026-2027" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Solo el curso 2025-2026" })).toBeNull();
    expect(screen.queryByTestId("lista-cursos")).toBeNull();
    expect(within(screen.getByTestId("mas-cursos")).getByText("+1 ▾")).toBeTruthy();

    await user.press(screen.getByTestId("mas-cursos"));
    expect(screen.getByTestId("lista-cursos")).toBeTruthy();
    expect(within(screen.getByTestId("mas-cursos")).getByText("+1 ▴")).toBeTruthy();

    await user.press(
      within(screen.getByTestId("lista-cursos")).getByRole("button", {
        name: "Solo el curso 2025-2026",
      }),
    );
    expect(screen.queryByTestId("lista-cursos")).toBeNull();
    const elegido = screen.getByRole("button", { name: "Solo el curso 2025-2026" });
    expect(elegido.props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.queryByRole("button", { name: "Solo el curso 2026-2027" })).toBeNull();
  });

  it("la lista de aulas y la de cursos no se abren a la vez", async () => {
    const user = userEvent.setup();
    await abrirUsuarios(user);

    await user.press(screen.getByTestId("mas-cursos"));
    await user.press(screen.getByTestId("mas-aulas"));
    expect(screen.queryByTestId("lista-cursos")).toBeNull();
    expect(screen.getByTestId("lista-aulas")).toBeTruthy();
  });

  it("cada rol lleva su etiqueta en la tabla", async () => {
    const user = userEvent.setup();
    await abrirUsuarios(user);

    expect(screen.getAllByTestId("rol-estudiante")).toHaveLength(2);
    expect(screen.getByTestId("rol-tutor")).toBeTruthy();
  });

  it("sin cursos creados solo sale «Todos»", async () => {
    const user = userEvent.setup();
    mockListar.mockResolvedValue({ success: true, data: { ...DATOS, cursos: [] } });
    await abrirUsuarios(user);

    expect(screen.getByRole("button", { name: "Mostrar todos los cursos" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Solo el curso/ })).toBeNull();
  });

  it("filtra por rol y por aula", async () => {
    const user = userEvent.setup();
    await abrirUsuarios(user);

    await user.press(screen.getByRole("button", { name: "Solo tutores" }));
    expect(screen.queryByText("Alejandro Pérez")).toBeNull();
    expect(screen.getByText("carmen.ruiz@purisima.es")).toBeTruthy();

    await user.press(screen.getByRole("button", { name: "Mostrar todos los roles" }));
    await user.press(screen.getByTestId("mas-aulas"));
    await user.press(
      within(screen.getByTestId("lista-aulas")).getByRole("button", {
        name: "Solo el aula Clase Círculo",
      }),
    );
    expect(screen.getByText("Miriam Núñez")).toBeTruthy();
    expect(screen.queryByText("Alejandro Pérez")).toBeNull();
  });

  it("busca por nombre, correo, aula o dieta", async () => {
    const user = userEvent.setup();
    await abrirUsuarios(user);

    await fireEvent.changeText(screen.getByTestId("buscar-usuario"), "gluten");
    expect(screen.getByText("Miriam Núñez")).toBeTruthy();
    expect(screen.queryByText("Alejandro Pérez")).toBeNull();

    await fireEvent.changeText(screen.getByTestId("buscar-usuario"), "zzz");
    expect(screen.getByText("Ningún usuario coincide con la búsqueda.")).toBeTruthy();
  });

  it("«Editar» abre la ficha 50b con esa persona y su rol", async () => {
    const user = userEvent.setup();
    await abrirUsuarios(user);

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
    await user.press(await screen.findByTestId("acceso-usuarios"));
    await screen.findByText("Cocina");

    await user.press(screen.getByTestId("editar-s1"));
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByText("Hugo · Inactivo")).toBeTruthy();
  });

  it("avisa y deja reintentar si no cargan los usuarios", async () => {
    mockListar.mockResolvedValueOnce({ success: false, error: "sin red" });
    const user = userEvent.setup();
    await render(<PanelAdministracion />);
    await user.press(await screen.findByTestId("acceso-usuarios"));

    expect(await screen.findByText(/No se han podido cargar los usuarios/)).toBeTruthy();
    await user.press(screen.getByLabelText("Reintentar la carga"));
    expect(await screen.findByText("Alejandro Pérez")).toBeTruthy();
  });
});
