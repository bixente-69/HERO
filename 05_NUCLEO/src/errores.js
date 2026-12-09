/**
 * Errores estándar del núcleo DesHero y catálogo congelado de códigos de error.
 * Cumple la especificación de DISENO.md §0 y §2.
 */

export class ErrorNucleo extends Error {
    constructor(codigo, mensaje, detalle = undefined) {
        super(mensaje);
        this.name = 'ErrorNucleo';
        this.codigo = codigo;
        this.detalle = detalle;
    }
}

export const CODIGOS = Object.freeze({
    manifiesto_ilegible: 'manifiesto_ilegible',
    manifiesto_invalido: 'manifiesto_invalido',
    esquemas_no_disponibles: 'esquemas_no_disponibles',
    id_duplicado: 'id_duplicado',
    dependencia_ausente: 'dependencia_ausente',
    dependencia_inactiva: 'dependencia_inactiva',
    dependencia_fallida: 'dependencia_fallida',
    dependencia_ciclo: 'dependencia_ciclo',
    contrato_desconocido: 'contrato_desconocido',
    contrato_version: 'contrato_version',
    contrato_incumplido: 'contrato_incumplido',
    pieza_no_carga: 'pieza_no_carga',
    pieza_no_inicia: 'pieza_no_inicia',
    sustituye_inexistente: 'sustituye_inexistente',
    sustitucion_incompatible: 'sustitucion_incompatible',
    sustitucion_ambigua: 'sustitucion_ambigua',
    sustitucion_encadenada: 'sustitucion_encadenada',
    mensaje_desconocido: 'mensaje_desconocido',
    payload_invalido: 'payload_invalido',
    esquema_no_cargado: 'esquema_no_cargado',
    esquema_no_soportado: 'esquema_no_soportado',
    coleccion_desconocida: 'coleccion_desconocida',
    id_invalido: 'id_invalido',
    documento_no_serializable: 'documento_no_serializable',
    personajes_protegidos: 'personajes_protegidos',
    coleccion_no_exportable: 'coleccion_no_exportable',
    no_encontrado: 'no_encontrado',
    archivo_ilegible: 'archivo_ilegible',
    formato_desconocido: 'formato_desconocido',
    version_no_soportada: 'version_no_soportada',
    documento_invalido: 'documento_invalido',
    duplicado: 'duplicado',
    area_desconocida: 'area_desconocida',
    ajuste_desconocido: 'ajuste_desconocido',
    ajuste_invalido: 'ajuste_invalido',
    sin_motor: 'sin_motor',
    sin_partida: 'sin_partida',
    paquete_invalido: 'paquete_invalido',
    personaje_invalido: 'personaje_invalido',
    motor_fallo: 'motor_fallo',
    accion_invalida: 'accion_invalida',
    paquete_no_encontrado: 'paquete_no_encontrado',
    carpeta_sin_elegir: 'carpeta_sin_elegir',
    carpeta_sin_permiso: 'carpeta_sin_permiso',
    carpeta_no_soportada: 'carpeta_no_soportada',
    fichero_no_encontrado: 'fichero_no_encontrado',
    nombre_no_valido: 'nombre_no_valido',
    servidor_no_responde: 'servidor_no_responde',
    carpeta_gestionada_por_servidor: 'carpeta_gestionada_por_servidor'
});
