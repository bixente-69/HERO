function crearPieza(modulo) {
    const pieza = {
        id: modulo.id,
        ruta: modulo.ruta,
        version: modulo.version,
        punto_entrada: modulo.punto_entrada ?? 'index.js',
        depende_de: [...(modulo.depende_de ?? [])],
        cumple: (modulo.cumple ?? []).map(contrato => ({ ...contrato })),
        activo: modulo.activo !== false,
        estado: modulo.activo === false ? 'inactiva' : 'pendiente'
    };
    if (modulo.sustituye !== undefined) pieza.sustituye = modulo.sustituye;
    if (typeof modulo.ayudas === 'string') pieza.ayudas = modulo.ayudas; // A10b-3: fichero de ayudas al pasar el ratón de la pieza (relativo a su carpeta)
    return pieza;
}

function registrar(pieza, errores, codigo, mensaje, detalle) {
    const error = { codigo, mensaje, pieza: pieza.id };
    if (detalle !== undefined) error.detalle = detalle;
    errores.push(error);
    if (pieza.estado !== 'fallida') {
        pieza.estado = 'fallida';
        pieza.error = error;
    }
}

function contratosQueFaltan(sustituto, original) {
    return original.cumple.filter(requerido => !sustituto.cumple.some(
        ofrecido => ofrecido.contrato === requerido.contrato && ofrecido.version === requerido.version
    ));
}

function componentesCiclicos(piezas, indice, sustituciones) {
    let siguiente = 0;
    const indices = new Map();
    const bajos = new Map();
    const pila = [];
    const enPila = new Set();
    const ciclicas = new Set();

    function dependencias(pieza) {
        return pieza.depende_de.map(id => sustituciones.get(id)?.id ?? id)
            .map(id => indice.get(id))
            .filter(dep => dep?.estado === 'pendiente');
    }

    function visitar(pieza) {
        indices.set(pieza, siguiente);
        bajos.set(pieza, siguiente++);
        pila.push(pieza);
        enPila.add(pieza);
        for (const dependencia of dependencias(pieza)) {
            if (!indices.has(dependencia)) {
                visitar(dependencia);
                bajos.set(pieza, Math.min(bajos.get(pieza), bajos.get(dependencia)));
            } else if (enPila.has(dependencia)) {
                bajos.set(pieza, Math.min(bajos.get(pieza), indices.get(dependencia)));
            }
        }
        if (bajos.get(pieza) !== indices.get(pieza)) return;
        const componente = [];
        let actual;
        do {
            actual = pila.pop();
            enPila.delete(actual);
            componente.push(actual);
        } while (actual !== pieza);
        const buclePropio = componente.length === 1 && dependencias(pieza).includes(pieza);
        if (componente.length > 1 || buclePropio) componente.forEach(item => ciclicas.add(item));
    }

    piezas.filter(pieza => pieza.estado === 'pendiente').forEach(pieza => {
        if (!indices.has(pieza)) visitar(pieza);
    });
    return ciclicas;
}

export function planificar(manifiesto, { firmas = {} } = {}) {
    void firmas;
    try {
        const piezas = (Array.isArray(manifiesto?.modulos) ? manifiesto.modulos : []).map(crearPieza);
        const errores = [];
        const indice = new Map();

        for (const pieza of piezas) {
            if (indice.has(pieza.id)) {
                registrar(pieza, errores, 'id_duplicado', `La pieza «${pieza.id}» repite un identificador ya usado.`);
            } else {
                indice.set(pieza.id, pieza);
            }
        }

        const contratos = new Map((Array.isArray(manifiesto?.contratos) ? manifiesto.contratos : [])
            .map(contrato => [contrato.id, contrato.version]));
        for (const pieza of piezas) {
            if (!pieza.activo || pieza.estado === 'fallida') continue;
            for (const cumple of pieza.cumple) {
                if (!contratos.has(cumple.contrato)) {
                    registrar(pieza, errores, 'contrato_desconocido',
                        `La pieza «${pieza.id}» declara el contrato desconocido «${cumple.contrato}».`);
                } else if (contratos.get(cumple.contrato) !== cumple.version) {
                    registrar(pieza, errores, 'contrato_version',
                        `La pieza «${pieza.id}» usa ${cumple.contrato}@${cumple.version}, pero se espera la versión ${contratos.get(cumple.contrato)}.`,
                        { contrato: cumple.contrato, version: cumple.version, esperada: contratos.get(cumple.contrato) });
                }
            }
        }

        const candidatos = new Map();
        for (const pieza of piezas) {
            if (!pieza.activo || pieza.estado === 'fallida' || pieza.sustituye === undefined) continue;
            const lista = candidatos.get(pieza.sustituye) ?? [];
            lista.push(pieza);
            candidatos.set(pieza.sustituye, lista);
        }
        for (const [objetivo, lista] of candidatos) {
            if (lista.length > 1) {
                for (const pieza of lista) registrar(pieza, errores, 'sustitucion_ambigua',
                    `La pieza «${pieza.id}» no puede sustituir a «${objetivo}»: hay varios sustitutos activos.`);
            }
        }

        const sustituciones = new Map();
        for (const pieza of piezas) {
            if (!pieza.activo || pieza.estado === 'fallida' || pieza.sustituye === undefined) continue;
            const original = indice.get(pieza.sustituye);
            if (!original) {
                registrar(pieza, errores, 'sustituye_inexistente',
                    `La pieza «${pieza.id}» intenta sustituir a «${pieza.sustituye}», que no existe.`);
                continue;
            }
            if (original.activo && original.sustituye !== undefined) {
                registrar(pieza, errores, 'sustitucion_encadenada',
                    `La pieza «${pieza.id}» no puede sustituir a «${original.id}» porque esta también es un sustituto activo.`);
                continue;
            }
            const faltan = contratosQueFaltan(pieza, original);
            if (faltan.length > 0) {
                registrar(pieza, errores, 'sustitucion_incompatible',
                    `La pieza «${pieza.id}» no cumple todos los contratos de «${original.id}».`, { faltan });
                continue;
            }
            if (!original.activo || original.estado === 'fallida') continue;
            original.estado = 'sustituida';
            original.sustituidaPor = pieza.id;
            sustituciones.set(original.id, pieza);
        }

        for (const pieza of piezas) {
            if (pieza.estado !== 'pendiente') continue;
            for (const id of pieza.depende_de) {
                const dependencia = indice.get(id);
                if (!dependencia) {
                    registrar(pieza, errores, 'dependencia_ausente',
                        `La pieza «${pieza.id}» depende de «${id}», que no existe.`);
                } else if (!dependencia.activo && !sustituciones.has(id)) {
                    registrar(pieza, errores, 'dependencia_inactiva',
                        `La pieza «${pieza.id}» depende de «${id}», que está inactiva.`);
                }
            }
        }

        let cambio = true;
        while (cambio) {
            cambio = false;
            for (const pieza of piezas) {
                if (pieza.estado !== 'pendiente') continue;
                const fallida = pieza.depende_de.find(id => {
                    const efectiva = sustituciones.get(id) ?? indice.get(id);
                    return efectiva?.estado === 'fallida';
                });
                if (fallida !== undefined) {
                    registrar(pieza, errores, 'dependencia_fallida',
                        `La pieza «${pieza.id}» depende de «${fallida}», que ha fallado.`);
                    cambio = true;
                }
            }
        }

        for (const pieza of componentesCiclicos(piezas, indice, sustituciones)) {
            registrar(pieza, errores, 'dependencia_ciclo',
                `La pieza «${pieza.id}» forma parte de un ciclo de dependencias.`);
        }
        cambio = true;
        while (cambio) {
            cambio = false;
            for (const pieza of piezas) {
                if (pieza.estado !== 'pendiente') continue;
                const fallida = pieza.depende_de.find(id => (sustituciones.get(id) ?? indice.get(id))?.estado === 'fallida');
                if (fallida !== undefined) {
                    registrar(pieza, errores, 'dependencia_fallida',
                        `La pieza «${pieza.id}» depende de «${fallida}», que ha fallado.`);
                    cambio = true;
                }
            }
        }

        const orden = [];
        const incluidos = new Set();
        while (true) {
            const siguiente = piezas.find(pieza => pieza.estado === 'pendiente' && !incluidos.has(pieza.id)
                && pieza.depende_de.every(id => {
                    const efectiva = sustituciones.get(id) ?? indice.get(id);
                    return efectiva?.estado !== 'pendiente' || incluidos.has(efectiva.id);
                }));
            if (!siguiente) break;
            orden.push(siguiente.id);
            incluidos.add(siguiente.id);
        }
        return { piezas, orden, errores };
    } catch (error) {
        return { piezas: [], orden: [], errores: [{
            codigo: 'manifiesto_invalido', mensaje: `No se pudo planificar el manifiesto: ${error?.message ?? String(error)}.`, pieza: 'manifiesto'
        }] };
    }
}

export function resolverModulo(piezas, id) {
    const pieza = piezas.find(item => item.id === id);
    if (!pieza) return undefined;
    if (pieza.estado === 'sustituida' && pieza.sustituidaPor !== undefined) {
        return piezas.find(item => item.id === pieza.sustituidaPor);
    }
    return pieza;
}
