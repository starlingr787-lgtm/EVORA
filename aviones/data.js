// Ejes: nariz en z=0, cola en z=29. +x = estribor (derecha mirando a la nariz), -x = babor.
// yaw=0 mira hacia la nariz (-z); yaw=PI mira hacia la cola (+z); yaw=+PI/2 mira a babor (-x).

export const STOPS = [
  {
    id: 'cabina',
    tour: ['parabrisas','pantallas','asiento-piloto','pedestal','overhead','puerta-cabina'],
    name: 'Cabina de mando',
    zone: 'Cockpit',
    text: 'Desde aquí se pilota el avión. Capitán a la izquierda, primer oficial a la derecha.',
    x: 0, z: 2.2, yaw: 0, eye: 1.5, pitch: -0.12,
  },
  {
    id: 'entrada',
    tour: ['asiento-tcp','puerta-pax','galley-del'],
    name: 'Entrada y galley delantero',
    zone: 'Zona delantera',
    text: 'Puertas de embarque, armario y la primera cocina del avión.',
    x: 0, z: 5.4, yaw: 0, eye: 1.65,
  },
  {
    id: 'cabina-pax',
    tour: ['cofres','asientos','ventanilla'],
    name: 'Cabina de pasajeros',
    zone: 'Cabina',
    text: '24 filas de 3+3 asientos, cofres superiores y ventanillas.',
    x: 0, z: 7.0, yaw: Math.PI, eye: 1.65,
  },
  {
    id: 'ala',
    tour: ['salida-ala'],
    name: 'Salida sobre el ala',
    zone: 'Cabina',
    text: 'Filas 11 y 12: ventanas-puerta de emergencia sobre el ala.',
    x: 0, z: 12.6, yaw: Math.PI, eye: 1.65,
  },
  {
    id: 'galley-trasero',
    tour: ['galley-tras'],
    name: 'Puertas y galley trasero',
    zone: 'Zona trasera',
    text: 'Puertas traseras y la cocina de popa, con carros de servicio.',
    x: 0, z: 24.2, yaw: Math.PI, eye: 1.65,
  },
  {
    id: 'banos',
    tour: ['puerta-bano'],
    name: 'Baños traseros',
    zone: 'Zona trasera',
    text: 'Dos lavabos a ambos lados del pasillo, junto a la pared de popa.',
    x: 0, z: 26.7, yaw: Math.PI, eye: 1.65,
  },
  {
    id: 'dentro-bano',
    tour: ['inodoro','detector'],
    name: 'Dentro del baño',
    zone: 'Zona trasera',
    text: 'Retrete de vacío, lavabo, espejo y detector de humo.',
    x: -0.62, z: 27.8, yaw: 2.3, eye: 1.6, pitch: -0.22,
  },
];

// Puntos de información (x, y, z en metros) mostrados como marcadores numerados.
export const HOTSPOTS = [
  {
    id: 'parabrisas', zone: 'Cabina de mando', title: 'Parabrisas',
    pos: [0, 1.62, 0.25],
    text: 'Los parabrisas son vidrio laminado de varias capas, con calefacción eléctrica para evitar hielo y vaho. Están diseñados para resistir el impacto de aves a velocidad de crucero.',
  },
  {
    id: 'pantallas', zone: 'Cabina de mando', title: 'Pantallas de vuelo',
    pos: [-0.55, 1.12, 0.68],
    text: 'Es la llamada «cabina de cristal». La pantalla primaria de vuelo (PFD) muestra actitud, velocidad, altitud y rumbo. La de navegación (ND) muestra la ruta y el entorno. En el centro, las pantallas de motores y sistemas.',
  },
  {
    id: 'asiento-piloto', zone: 'Cabina de mando', title: 'Asientos de los pilotos',
    pos: [-0.62, 1.25, 1.95],
    text: 'Son regulables en altura y distancia para que cada piloto coloque los ojos en la misma posición de referencia frente a los instrumentos. Llevan arnés de cuatro o cinco puntos.',
  },
  {
    id: 'pedestal', zone: 'Cabina de mando', title: 'Pedestal central',
    pos: [0, 0.95, 1.3],
    text: 'Aquí están las palancas de gases, el mando de flaps y los ordenadores de gestión de vuelo, donde se introduce la ruta. Entre los dos asientos, queda al alcance de ambos pilotos.',
  },
  {
    id: 'overhead', zone: 'Cabina de mando', title: 'Panel superior',
    pos: [0, 1.93, 1.3],
    text: 'Concentra los sistemas del avión: eléctrico, combustible, hidráulico, presurización, aire acondicionado, APU y luces. Cada panel se agrupa por sistema, con luces de estado.',
  },
  {
    id: 'puerta-cabina', zone: 'Cabina de mando', title: 'Puerta de la cabina',
    pos: [0.55, 1.4, 3.15],
    text: 'Desde 2001 las puertas de cabina son reforzadas y se bloquean desde dentro. Se abre con un código o por una llamada de la tripulación, y resiste fuerza e impactos.',
  },
  {
    id: 'asiento-tcp', zone: 'Zona delantera', title: 'Asiento plegable de la tripulación',
    pos: [-1.0, 1.05, 3.5],
    text: 'Los tripulantes de cabina se sientan aquí en despegue y aterrizaje, mirando a los pasajeros. Se pliega solo contra la pared y lleva arnés de hombros.',
  },
  {
    id: 'puerta-pax', zone: 'Zona delantera', title: 'Puerta de pasajeros',
    pos: [-1.38, 1.3, 3.85],
    text: 'Las puertas llevan un tobogán de evacuación inflable. En posición «armada», al abrirla desde dentro el tobogán se infla automáticamente. Antes de abrir en el aeropuerto, la tripulación la pone en «desarmada».',
  },
  {
    id: 'galley-del', zone: 'Zona delantera', title: 'Galley delantero',
    pos: [1.15, 1.2, 5.0],
    text: 'La cocina del avión: hornos eléctricos para calentar comida, cafeteras y carros de servicio con freno. Los carros se guardan en huecos que los sujetan durante el despegue.',
  },
  {
    id: 'cofres', zone: 'Cabina', title: 'Cofres superiores',
    pos: [1.05, 1.95, 9.6],
    text: 'Cada cofre soporta un peso máximo. Por eso el equipaje de mano está limitado. Los cierres evitan que se abran con la turbulencia.',
  },
  {
    id: 'asientos', zone: 'Cabina', title: 'Asientos de pasajeros',
    pos: [0.52, 1.0, 9.0],
    text: 'La distancia entre filas (pitch) en clase económica suele estar entre 28 y 32 pulgadas. Los asientos están certificados para aguantar fuerzas de varios g en caso de impacto.',
  },
  {
    id: 'ventanilla', zone: 'Cabina', title: 'Ventanilla',
    pos: [-1.82, 1.2, 8.6],
    text: 'Cada ventanilla tiene varias capas. La exterior soporta la presión de cabina, y un pequeño orificio en la capa intermedia equilibra la presión. Su forma ovalada evita concentrar tensiones en las esquinas.',
  },
  {
    id: 'salida-ala', zone: 'Cabina', title: 'Salida de emergencia',
    pos: [1.78, 1.25, 14.4],
    text: 'La ventana-puerta sobre el ala se retira hacia dentro y se deja a un lado. Los pasajeros de estas filas deben poder abrirla, por eso la tripulación comprueba antes del despegue que quieran y puedan hacerlo.',
  },
  {
    id: 'galley-tras', zone: 'Zona trasera', title: 'Galley trasero',
    pos: [1.15, 1.25, 26.8],
    text: 'La cocina de popa hace de centro de operaciones de la tripulación durante el servicio. Los carros se guardan y se aseguran con frenos y pestillos antes del aterrizaje.',
  },
  {
    id: 'puerta-bano', zone: 'Zona trasera', title: 'Puerta del baño',
    pos: [0.45, 1.5, 28.0],
    text: 'Es plegable y lleva un indicador de ocupado. Por seguridad, la tripulación puede abrirla desde fuera con un mecanismo oculto tras la placa «LAVATORY».',
  },
  {
    id: 'inodoro', zone: 'Baño', title: 'Retrete de vacío',
    pos: [-1.3, 0.75, 28.55],
    text: 'La mayoría usa un sistema de vacío, con muy poco líquido de enjuague. Los residuos van a un depósito que se vacía en tierra, entre vuelos.',
  },
  {
    id: 'detector', zone: 'Baño', title: 'Detector de humo',
    pos: [-0.95, 1.75, 28.1],
    text: 'Cada baño lleva un detector de humo, y bajo el lavabo hay una botella extintora automática en el compartimento de residuos, que se activa por temperatura.',
  },
];
