const ESTADO_BASE = {
  "formato": "deshero_estado",
  "version": 1,
  "sistema": "deshero",
  "ajustes": {
    "dados_heroes": "mesa",
    "zargon_auto": true,
    "zargon_persigue_tras_atacar": true,
    "reglas_casa": {
      "mobiliario_bloquea_paso": true
    }
  },
  "rng": {
    "semilla": 42,
    "contador": 0,
    "forzadas": {
      "combate": [
        "calavera",
        "escudo_blanco"
      ],
      "movimiento": [
        3,
        4
      ]
    }
  },
  "mision": {
    "id": "ejemplo_m1",
    "titulo": "La Prueba",
    "estado": "en_curso",
    "objetivo": {
      "tipo": "matar_jefe",
      "descripcion": "Derrota al jefe del sótano",
      "donde": "J3",
      "cumplido": false
    }
  },
  "datos": {
    "geometria": {
      "cols": 12,
      "rows": 6,
      "hwalls": [
        [
          1,
          1
        ],
        [
          2,
          1
        ],
        [
          3,
          1
        ]
      ],
      "vwalls": [
        [
          1,
          1
        ],
        [
          13,
          1
        ]
      ],
      "cell_type": [
        "RRRRRRRRRRRR",
        "RRRRRRRRRRRR",
        "RRRRRRRRRRRR",
        "RRRRRRRRRRRR",
        "RRRRRRRRRRRR",
        "RRRRRRRRRRRR"
      ],
      "rooms": [
        {
          "id": "S1",
          "c1": 1,
          "r1": 1,
          "c2": 6,
          "r2": 6
        },
        {
          "id": "S2",
          "c1": 7,
          "r1": 1,
          "c2": 12,
          "r2": 6
        }
      ]
    },
    "catalogo": {
      "enemigos": {
        "orco": {
          "id": "orco",
          "nombre": "Orco",
          "miniatura": "miniaturas/orco.png",
          "stats": {
            "movimiento": 8,
            "ataque": 3,
            "defensa": 2,
            "cuerpo": 1,
            "mente": 1
          }
        }
      },
      "personajes": {
        "barbaro": {
          "id": "barbaro",
          "nombre": "Bárbaro",
          "miniatura": "miniaturas/barbaro.png"
        }
      },
      "equipo": {
        "espada_ancha": {
          "id": "espada_ancha",
          "nombre": "Espada ancha",
          "ataque_dados": 3,
          "alcance": "adyacente"
        }
      },
      "trampas": {
        "trampa_foso": {
          "id": "trampa_foso",
          "nombre": "Trampa de foso",
          "dano": {
            "pc_fijo": 1
          }
        }
      }
    }
  },
  "tablero": {
    "puertas": [
      {
        "id": "p1",
        "pos": "F3",
        "borde": "E",
        "estado": "cerrada"
      },
      {
        "id": "p2",
        "pos": "G5",
        "borde": "W",
        "estado": "secreta",
        "descubierta": false
      }
    ],
    "muebles": [
      {
        "id": "mb1",
        "ref": "cofre_tesoro",
        "pos": "B5",
        "w": 1,
        "h": 1,
        "altura": "bajo",
        "revelado": true,
        "trampa": null
      }
    ],
    "casillas_bloqueadas": [
      {
        "pos": "D6",
        "revelada": false
      }
    ],
    "trampas": [
      {
        "id": "t1",
        "ref": "trampa_foso",
        "pos": "C3",
        "descubierta": false,
        "activada": false,
        "ficha": false,
        "desactivada": false
      }
    ],
    "escalera": {
      "pos": "A1",
      "w": 2,
      "h": 2
    },
    "objetos_suelo": [],
    "reveladas": {
      "habitaciones": [
        "S1"
      ],
      "casillas": [
        "A1:F6"
      ]
    }
  },
  "figuras": [
    {
      "id": "h1",
      "bando": "heroe",
      "ref": "barbaro",
      "clase": "Bárbaro",
      "nombre": "Brynn",
      "personaje": "pj_brynn_01",
      "pos": "B2",
      "w": 1,
      "h": 1,
      "pc": 8,
      "pc_max": 8,
      "pm": 2,
      "pm_max": 2,
      "ataque_dados": 3,
      "defensa_dados": 2,
      "movimiento_dados": 2,
      "base": {
        "pc_max": 8,
        "pm_max": 2,
        "ataque_dados": 2,
        "defensa_dados": 2,
        "movimiento_dados": 2
      },
      "arma": "espada_ancha",
      "equipo": [
        {
          "ref": "espada_ancha",
          "equipado": true
        }
      ],
      "hechizos": [],
      "habilidades": [
        {
          "ref": "hoja_del_destino"
        }
      ],
      "estados": [],
      "oro": 0,
      "vivo": true,
      "en_foso": false,
      "oculto": false,
      "fichas_calavera": 0,
      "posesiones": []
    },
    {
      "id": "m1",
      "bando": "monstruo",
      "ref": "orco",
      "pos": "E4",
      "w": 1,
      "h": 1,
      "pc": 1,
      "pc_max": 1,
      "ataque_dados": 3,
      "defensa_dados": 2,
      "movimiento": 8,
      "vivo": true,
      "fichas_calavera": 0
    }
  ],
  "turno": {
    "ronda": 1,
    "fase": "heroes",
    "actor": "h1",
    "orden": [
      "h1"
    ],
    "jugaron": [],
    "monstruos_activados": [],
    "movimiento": {
      "total": null,
      "restante": 0,
      "casillas_gastadas": 0,
      "estado": "sin_empezar"
    },
    "accion_usada": false,
    "accion": null,
    "declaraciones": []
  },
  "pendiente": null,
  "mazos": {
    "tesoro": {
      "robo": [
        "tesoro_oro_a",
        "tesoro_peligro_a"
      ],
      "descarte": [],
      "barajado": true
    }
  },
  "exploraciones": [],
  "fin": null
};

const clonar = valor => JSON.parse(JSON.stringify(valor));

export function nuevaPartida({ paquete, personajes, ajustes, semilla }) {
    const estado = clonar(ESTADO_BASE);
    estado.ajustes = { ...estado.ajustes, ...clonar(ajustes) };
    estado.rng.semilla = semilla ?? 1;
    estado.mision.id = paquete.id;
    return estado;
}

export function aplicar(estado, accion) {
    const siguiente = clonar(estado);
    let eventos;
    if (accion.tipo === 'terminar_turno') {
        siguiente.turno.ronda += 1;
        eventos = [{ tipo: 'turno_heroe_terminado', heroe: accion.actor, motivo: 'voluntario' }];
    } else {
        eventos = [{ tipo: 'accion_rechazada', accion: accion.tipo, actor: accion.actor, motivo: 'fuera_de_fase' }];
    }
    return { estado: siguiente, eventos };
}

export function crearPartida(estado, { id, paquete_id, personajes }) {
    return {
        formato: 'deshero_partida', version: 1, id, paquete_id,
        estado_inicial: clonar(estado), registro: [], estado: clonar(estado),
        personajes: clonar(personajes)
    };
}

function repetir(partida, registro) {
    let estado = clonar(partida.estado_inicial);
    const rehecho = [];
    for (const entrada of registro) {
        const resultado = aplicar(estado, entrada.accion);
        estado = resultado.estado;
        rehecho.push({ n: rehecho.length + 1, accion: clonar(entrada.accion), eventos: clonar(resultado.eventos) });
    }
    return { estado, registro: rehecho };
}

export function deshacer(partida) {
    const copia = clonar(partida);
    if (copia.registro.length === 0) {
        const accion = { tipo: 'deshacer', actor: 'jugador' };
        const eventos = [{ tipo: 'accion_rechazada', accion: 'deshacer', actor: accion.actor, motivo: 'no_hay_nada_que_deshacer' }];
        copia.registro.push({ n: 1, accion, eventos: clonar(eventos) });
        return { partida: copia, eventos };
    }
    const { estado, registro } = repetir(copia, copia.registro.slice(0, -1));
    copia.estado = estado;
    copia.registro = registro;
    return { partida: copia, eventos: [{ tipo: 'partida_deshecha', acciones_deshechas: 1 }] };
}

export function aplicarEnPartida(partida, accion) {
    if (accion.tipo === 'deshacer') return deshacer(partida);
    const copia = clonar(partida);
    const { estado, eventos } = aplicar(copia.estado, accion);
    copia.estado = estado;
    copia.registro.push({ n: copia.registro.length + 1, accion: clonar(accion), eventos: clonar(eventos) });
    return { partida: copia, eventos: clonar(eventos) };
}
