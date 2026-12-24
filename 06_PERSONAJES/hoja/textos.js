const MOTIVOS = {
  foso_abierto: 'No puedes pararte en un foso abierto: solo puedes saltarlo, y la casilla de detr\u00e1s tiene que estar libre.',
  no_es_su_turno: 'No es su turno.', fuera_de_fase: 'No se puede hacer en esta fase.',
  accion_ya_usada: 'La acción ya se ha usado.', movimiento_terminado: 'El movimiento ya ha terminado.',
  sin_movimiento: 'No queda movimiento.', ruta_invalida: 'La ruta no es válida.',
  camino_bloqueado: 'El camino está bloqueado.', casilla_ocupada: 'La casilla está ocupada.',
  entrada_sin_puerta: 'Hay que entrar por una puerta.', no_adyacente: 'El objetivo no está adyacente.',
  fuera_de_alcance: 'El objetivo está fuera de alcance.', sin_linea_de_vision: 'No hay línea de visión.', esta_dominado: 'Está bajo el control de Zargon.', botin_impide_atacar: 'Lleva el oro de Ollar: con las manos llenas solo puede moverse.', botin_nadie_al_lado: 'No tiene a ningún compañero justo al lado.', medio_cuerpo_tras_esquina: 'Tras la esquina solo le asoma medio cuerpo: el disparo es casi imposible.',
  puerta_sellada: 'La puerta está sellada.', monstruos_a_la_vista: 'Hay monstruos a la vista.', sala_ya_explorada: 'La sala ya se ha explorado.',
  fuera_de_sala: 'Hay que estar dentro de la sala.', declaracion_requerida: 'Falta la declaración previa.',
  no_permitido_a_figura: 'La figura no puede hacer eso.', no_puede_equipar: 'El personaje no puede equipar ese objeto.',
  arma_no_permitida: 'El personaje no puede usar esa arma.', objetivo_no_afectado: 'El objetivo no queda afectado.',
  objeto_no_poseido: 'El personaje no posee ese objeto.', sin_hechizo: 'El personaje no tiene ese hechizo.',
  hechizo_ya_usado: 'El hechizo ya se ha usado.', hechizos_sin_elegir: 'Faltan hechizos por elegir antes de empezar la misión.',
  hechizo_ya_repartido: 'Otro héroe ya tiene ese grupo de hechizos.', cupo_de_magia_superado: 'El personaje ya tiene todos los hechizos que le tocan.', pm_insuficientes: 'No hay suficientes puntos de mente.',
  objetivo_invalido: 'El objetivo no es válido.', puerta_no_cerrada: 'La puerta no está cerrada.',
  puerta_no_cerrable: 'La puerta no se puede cerrar.', sin_herramientas: 'Faltan herramientas.',
  trampa_no_descubierta: 'La trampa no se ha descubierto.', requisitos_salto: 'No se cumplen los requisitos del salto.',
  trampa_no_saltable: 'La trampa no se puede saltar.', trampa_no_desactivable: 'La trampa no se puede desactivar.',
  pendiente_sin_resolver: 'Hay una acción pendiente sin resolver.', nada_pendiente: 'No hay nada pendiente.',
  solo_zargon: 'Esta información está reservada a Zargon.', partida_terminada: 'La partida ha terminado.',
  figura_muerta: 'La figura está muerta.', ya_actuo: 'El héroe ya ha actuado.',
  no_encontrado: 'No se ha encontrado el elemento.', recompensa_no_automatica: 'La recompensa debe aplicarla el jugador.',
  oro_insuficiente: 'No hay oro suficiente.', articulo_no_disponible: 'El artículo no está disponible.', articulo_no_vendible: 'El artículo no se puede vender.',
  version_no_soportada: 'La versión del archivo no está soportada.', personaje_invalido: 'El personaje no es válido.',
  personaje_muerto: 'El personaje está muerto.', valor_fuera_de_rango: 'El valor está fuera de rango.',
  duplicado: 'El elemento ya existe.', no_hay_nada_que_deshacer: 'No hay nada que deshacer.',
  heroe_sin_posicion: 'Hay un héroe sin casilla de salida: hay que colocarlo antes de empezar.',
  escalera_sin_sitio: 'No hay sitio libre en la escalera para empezar la misión.',
  busqueda_prohibida: 'Aquí no se puede buscar.',
  equipo_requisado: 'Le han quitado el equipo: hasta recuperarlo no puede usar armas, objetos, pociones ni hechizos.',
};

export function textoMotivo(motivo) {
  return MOTIVOS[motivo] ?? `No se ha podido hacer: ${motivo}.`;
}

export const SIN_NOMBRE = 'Héroe sin nombre';
export const SIN_NOMBRE_OBJETO = 'Objeto sin nombre';

export function avisoPersonajeDanado(nombre) {
  return nombre
    ? `No se ha podido abrir el personaje «${nombre}»: la ficha está dañada.`
    : 'No se ha podido abrir un personaje guardado: la ficha está dañada.';
}

export function textoEvento(evento) {
  const e = evento ?? {};
  const textos = {
    personaje_creado: 'Personaje creado.',
    personaje_ajustado: `${String(e.campo ?? '').toUpperCase()}: ${e.antes} → ${e.despues}`,
    oro_cambiado: `Oro: ${e.antes} → ${e.despues}`,
    compra_realizada: 'Compra realizada.', venta_realizada: 'Venta realizada.', equipo_cambiado: 'Equipo actualizado.',
    mision_anotada: 'Misión anotada.', recompensa_aplicada: 'Recompensa aplicada.',
    recompensa_sugerida: 'Recompensa sugerida.', recursos_restaurados: 'Recursos restaurados.',
    personaje_muerto: 'Personaje marcado como muerto.', personaje_renombrado: 'Personaje renombrado.',
    personaje_exportado: 'Personaje exportado.', personaje_importado: 'Personaje importado.',
    personaje_borrado: 'Personaje borrado.',
    historial_borrado: 'Historial borrado.',
  };
  return textos[e.tipo] ?? e.tipo;
}
