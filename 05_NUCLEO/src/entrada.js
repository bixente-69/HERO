/**
 * Monta la interfaz de entrada de DesHero (pasos 1 y 2).
 * Cumple ESPECIFICACION_A8n.md §10.3 y GANCHOS_A8n.md.
 */

function fijarClase(elemento, clase) {
    elemento.className = clase;
    elemento.setAttribute('class', clase);
}

function fijarDesactivado(elemento, desactivado) {
    elemento.disabled = Boolean(desactivado);
    if (desactivado) {
        elemento.setAttribute('disabled', '');
    } else {
        elemento.removeAttribute('disabled');
    }
}

function formatearTextoVersion(verObj) {
    if (!verObj || typeof verObj !== 'object' || !verObj.version) return null;
    let fechaAmigable = '';
    if (verObj.fecha) {
        const partes = String(verObj.fecha).split('-');
        if (partes.length === 3) {
            fechaAmigable = `${partes[2]}/${partes[1]}/${partes[0]}`;
        } else {
            fechaAmigable = String(verObj.fecha);
        }
    }
    const tajoPart = verObj.tajo ? ` · tajo ${verObj.tajo}` : '';
    const fechaPart = fechaAmigable ? ` · ${fechaAmigable}` : '';
    return `DesHero ${verObj.version}${tajoPart}${fechaPart}`;
}

async function cargarVersionJson(opciones = {}) {
    if (typeof opciones.leer === 'function') {
        try {
            const raw = await opciones.leer('datos/version.json');
            return typeof raw === 'string' ? JSON.parse(raw) : raw;
        } catch (_) {
            return null;
        }
    }
    if (typeof fetch === 'function') {
        try {
            const resp = await fetch(new URL('../datos/version.json', import.meta.url));
            if (resp.ok) return await resp.json();
        } catch (_) {}
    }
    if (typeof process !== 'undefined' && process.versions?.node) {
        try {
            const { readFile } = await import('node:fs/promises');
            const texto = await readFile(new URL('../datos/version.json', import.meta.url), 'utf8');
            return JSON.parse(texto);
        } catch (_) {}
    }
    return null;
}

function resolverNavegacion(navegar, destino) {
    if (!navegar || !destino) return;
    const indiceBarra = destino.indexOf('/');
    if (indiceBarra === -1) {
        navegar(destino);
    } else {
        const area = destino.slice(0, indiceBarra);
        const sub = destino.slice(indiceBarra + 1);
        if (area === 'jugar') {
            navegar('jugar', { vista: sub });
        } else if (area === 'juego') {
            navegar('juego', { id: sub });
        } else {
            navegar(area, { sub });
        }
    }
}

export function montarEntrada(contenedor, opciones = {}) {
    const documento = opciones.documento ?? contenedor?.ownerDocument ?? globalThis.document;
    const pantalla = opciones.pantalla === 'juego' ? 'juego' : 'inicio';
    let desmontado = false;

    const resolverMarca = (ruta) => (opciones.url?.marca ? opciones.url.marca(ruta) : (ruta || ''));
    const resolverMiniatura = (id) => (opciones.url?.miniatura ? opciones.url.miniatura(id) : (id || ''));
    const resolverIcono = (nombre) => (opciones.url?.icono ? opciones.url.icono(nombre) : (nombre || ''));

    const datos = opciones.datos || {};
    const listaJuegos = Array.isArray(datos.juegos) ? datos.juegos : (datos.juegos?.juegos ?? []);
    const mapaAccesos = datos.accesos?.juegos ?? datos.accesos ?? {};

    const nodos = [];

    if (pantalla === 'inicio') {
        if (opciones.aviso?.tipo === 'juego_en_construccion') {
            const avisoDiv = documento.createElement('div');
            avisoDiv.setAttribute('data-aviso', 'juego_en_construccion');
            fijarClase(avisoDiv, 'aviso-error');
            const nombreJuego = opciones.aviso.nombre || 'Ese juego';
            avisoDiv.textContent = `${nombreJuego} todavía está en construcción.`;
            nodos.push(avisoDiv);
        }

        const h1 = documento.createElement('h1');
        h1.setAttribute('tabindex', '-1');
        h1.tabIndex = -1;
        h1.textContent = '¿A qué quieres jugar?';
        nodos.push(h1);

        const subtitulo = documento.createElement('p');
        fijarClase(subtitulo, 'subtitulo-pantalla');
        subtitulo.textContent = 'Elige el juego. Después podrás empezar una partida nueva o seguir una que dejaste guardada.';
        nodos.push(subtitulo);

        const grid = documento.createElement('div');
        fijarClase(grid, 'grid-inicio');

        for (const juego of listaJuegos) {
            const article = documento.createElement('article');
            fijarClase(article, 'tarjeta tarjeta-juego');
            article.setAttribute('data-juego', juego.id);
            article.setAttribute('data-estado', juego.estado);

            const esActivo = juego.estado === 'activo';

            if (esActivo) {
                if (juego.imagen) {
                    const imgLogo = documento.createElement('img');
                    fijarClase(imgLogo, 'tarjeta-juego-logo');
                    const srcLogo = resolverMarca(juego.imagen);
                    imgLogo.setAttribute('src', srcLogo);
                    if (juego.imagen_grande) {
                        imgLogo.setAttribute('srcset', `${resolverMarca(juego.imagen_grande)} 1600w, ${srcLogo} 800w`);
                    }
                    imgLogo.setAttribute('alt', juego.alt || juego.nombre || '');
                    article.append(imgLogo);
                }
            } else {
                if (juego.imagen) {
                    const banner = documento.createElement('div');
                    fijarClase(banner, 'banner-herodes');

                    const imgLogo = documento.createElement('img');
                    fijarClase(imgLogo, 'tarjeta-juego-logo');
                    const srcLogo = resolverMarca(juego.imagen);
                    imgLogo.setAttribute('src', srcLogo);
                    if (juego.imagen_grande) {
                        imgLogo.setAttribute('srcset', `${resolverMarca(juego.imagen_grande)} 1600w, ${srcLogo} 800w`);
                    }
                    imgLogo.setAttribute('alt', juego.alt || juego.nombre || '');

                    const cinta = documento.createElement('div');
                    fijarClase(cinta, 'cinta-esquina');
                    cinta.textContent = 'En construcción';

                    banner.append(imgLogo, cinta);
                    article.append(banner);
                } else {
                    const banner = documento.createElement('div');
                    fijarClase(banner, 'banner-herodes');

                    const cinta = documento.createElement('div');
                    fijarClase(cinta, 'cinta-esquina');
                    cinta.textContent = 'En construcción';
                    banner.append(cinta);

                    if (Array.isArray(juego.heroes_provisional) && juego.heroes_provisional.length > 0) {
                        const filaAvatares = documento.createElement('div');
                        fijarClase(filaAvatares, 'fila-avatares-herodes');
                        for (const heroId of juego.heroes_provisional) {
                            const imgAvatar = documento.createElement('img');
                            fijarClase(imgAvatar, 'avatar-herodes');
                            imgAvatar.setAttribute('src', resolverMiniatura(heroId));
                            imgAvatar.setAttribute('width', '88');
                            imgAvatar.setAttribute('height', '88');
                            const altTexto = heroId ? heroId[0].toUpperCase() + heroId.slice(1) : '';
                            imgAvatar.setAttribute('alt', altTexto);
                            filaAvatares.append(imgAvatar);
                        }
                        banner.append(filaAvatares);
                    }
                    article.append(banner);
                }
            }

            const cuerpo = documento.createElement('div');
            fijarClase(cuerpo, 'tarjeta-juego-cuerpo');

            const bloqueTexto = documento.createElement('div');
            const h2 = documento.createElement('h2');
            h2.textContent = juego.nombre || '';
            h2.setAttribute('data-pantalla', 'inicio');
            h2.setAttribute('data-modo-desarrollo', String(Boolean(opciones.modoDesarrollo)));

            const pTexto = documento.createElement('p');
            pTexto.textContent = juego.texto || '';
            bloqueTexto.append(h2, pTexto);

            if (esActivo) {
                const btn = documento.createElement('a');
                btn.setAttribute('role', 'button');
                fijarClase(btn, 'btn btn-principal btn-ancho');
                btn.setAttribute('data-accion', 'abrir-juego');
                btn.setAttribute('data-juego', juego.id);
                btn.textContent = juego.boton || `Jugar a ${juego.nombre}`;
                btn.addEventListener('click', (evento) => {
                    evento.preventDefault?.();
                    opciones.navegar?.('juego', { id: juego.id });
                });
                cuerpo.append(bloqueTexto, btn);
            } else {
                const btn = documento.createElement('button');
                btn.type = 'button';
                fijarDesactivado(btn, true);
                fijarClase(btn, 'btn btn-secundario btn-ancho');
                btn.setAttribute('data-accion', 'abrir-juego');
                btn.setAttribute('data-juego', juego.id);
                btn.textContent = juego.boton || 'Aún no se puede jugar';
                cuerpo.append(bloqueTexto, btn);
            }

            // Cuaderno de juego (13_CUADERNO): enlace a las reglas de ESTE juego, también si aún está en construcción.
            if (juego.cuaderno && typeof juego.cuaderno === 'object' && juego.cuaderno.destino) {
                const enlaceCuaderno = documento.createElement('a');
                enlaceCuaderno.setAttribute('role', 'button');
                fijarClase(enlaceCuaderno, 'btn-enlace enlace-cuaderno-juego');
                enlaceCuaderno.setAttribute('data-accion', 'abrir-cuaderno');
                enlaceCuaderno.setAttribute('data-juego', juego.id);
                enlaceCuaderno.textContent = juego.cuaderno.texto || `Reglas de ${juego.nombre}`;
                enlaceCuaderno.addEventListener('click', (evento) => {
                    evento.preventDefault?.();
                    resolverNavegacion(opciones.navegar, juego.cuaderno.destino);
                });
                cuerpo.append(enlaceCuaderno);
            }

            article.append(cuerpo);
            grid.append(article);
        }

        // Cuaderno de juego (13_CUADERNO): visible en el primer menú, para los dos juegos. Datos en juegos.json → «cuaderno».
        const datosCuaderno = Array.isArray(datos.juegos) ? null : datos.juegos?.cuaderno;
        if (datosCuaderno && datosCuaderno.destino) {
            const tarjetaCuaderno = documento.createElement('a');
            tarjetaCuaderno.setAttribute('role', 'button');
            fijarClase(tarjetaCuaderno, 'tarjeta-cuaderno');
            tarjetaCuaderno.setAttribute('data-accion', 'abrir-cuaderno');
            tarjetaCuaderno.setAttribute('data-juego', 'todos');
            if (datosCuaderno.icono) {
                const imgCuaderno = documento.createElement('img');
                fijarClase(imgCuaderno, 'tarjeta-cuaderno-icono');
                imgCuaderno.setAttribute('src', resolverIcono(datosCuaderno.icono));
                imgCuaderno.setAttribute('width', '56');
                imgCuaderno.setAttribute('height', '56');
                imgCuaderno.setAttribute('alt', '');
                imgCuaderno.setAttribute('aria-hidden', 'true');
                tarjetaCuaderno.append(imgCuaderno);
            }
            const textosCuaderno = documento.createElement('span');
            fijarClase(textosCuaderno, 'tarjeta-cuaderno-textos');
            const tituloCuaderno = documento.createElement('strong');
            tituloCuaderno.textContent = datosCuaderno.titulo || 'Cuaderno de juego';
            const descCuaderno = documento.createElement('span');
            descCuaderno.textContent = datosCuaderno.texto || '';
            textosCuaderno.append(tituloCuaderno, descCuaderno);
            tarjetaCuaderno.append(textosCuaderno);
            tarjetaCuaderno.addEventListener('click', (evento) => {
                evento.preventDefault?.();
                resolverNavegacion(opciones.navegar, datosCuaderno.destino);
            });
            nodos.push(tarjetaCuaderno);
        }

        nodos.push(grid);

        const pie = documento.createElement('div');
        fijarClase(pie, 'pie-version');
        const versionObjInicio = datos.version ?? (typeof opciones.version === 'object' ? opciones.version : null);
        const textoVersionInicio = formatearTextoVersion(versionObjInicio);
        if (textoVersionInicio) {
            pie.setAttribute('data-zona', 'version');
            pie.textContent = textoVersionInicio;
            nodos.push(pie);
        } else if (opciones.version && typeof opciones.version === 'string') {
            pie.textContent = `HERO ${opciones.version}`;
            nodos.push(pie);
            // A8m: el texto del manifiesto es solo el primero; la etiqueta completa sale de datos/version.json
            cargarVersionJson(opciones).then((vObj) => {
                if (desmontado) return;
                const txt = formatearTextoVersion(vObj);
                if (txt) {
                    pie.setAttribute('data-zona', 'version');
                    pie.textContent = txt;
                }
            }).catch(() => {});
        } else if (datos.version === undefined) {
            cargarVersionJson(opciones).then((vObj) => {
                if (desmontado) return;
                const txt = formatearTextoVersion(vObj);
                if (txt) {
                    pie.setAttribute('data-zona', 'version');
                    pie.textContent = txt;
                    if (!pie.parentNode && contenedor) {
                        contenedor.append(pie);
                    }
                }
            }).catch(() => {});
        }

        contenedor.setAttribute('data-pantalla', 'inicio');
        contenedor.removeAttribute('data-juego');
        contenedor.replaceChildren(...nodos);
    } else {
        // pantalla === 'juego'
        const juegoId = opciones.juegoId || 'deshero';
        const juego = listaJuegos.find((j) => j.id === juegoId) || { id: juegoId, nombre: 'DesHero' };
        const datosJuego = mapaAccesos[juegoId] || {};

        const enlaceVolver = documento.createElement('a');
        fijarClase(enlaceVolver, 'btn-enlace');
        enlaceVolver.setAttribute('role', 'button');
        enlaceVolver.setAttribute('data-accion', 'cambiar-juego');
        enlaceVolver.textContent = datosJuego.volver?.texto || 'Cambiar de juego';
        const destinoVolver = datosJuego.volver?.destino || 'inicio';
        enlaceVolver.addEventListener('click', (evento) => {
            evento.preventDefault?.();
            resolverNavegacion(opciones.navegar, destinoVolver);
        });
        nodos.push(enlaceVolver);

        if (juego.imagen) {
            const bannerImg = documento.createElement('img');
            fijarClase(bannerImg, 'banner-deshero');
            const srcBanner = resolverMarca(juego.imagen);
            bannerImg.setAttribute('src', srcBanner);
            if (juego.imagen_grande) {
                bannerImg.setAttribute('srcset', `${resolverMarca(juego.imagen_grande)} 1600w, ${srcBanner} 800w`);
                bannerImg.setAttribute('sizes', '(min-width: 800px) 680px, 100vw');
            }
            bannerImg.setAttribute('alt', juego.alt || juego.nombre || 'DesHero');
            nodos.push(bannerImg);
        }

        const h1 = documento.createElement('h1');
        h1.setAttribute('tabindex', '-1');
        h1.tabIndex = -1;
        h1.textContent = datosJuego.titulo || '¿Qué quieres hacer?';
        nodos.push(h1);

        if (opciones.aviso?.tipo === 'guardada') {
            const avisoDiv = documento.createElement('div');
            fijarClase(avisoDiv, 'aviso-guardada');
            avisoDiv.setAttribute('data-aviso', 'guardada');

            const nombrePartida = opciones.aviso.nombre;
            const frasePrincipal = nombrePartida
                ? `Partida «${nombrePartida}» guardada. La encontrarás en «Continuar una partida guardada».`
                : `Partida guardada. La encontrarás en «Continuar una partida guardada».`;

            avisoDiv.append(frasePrincipal);

            if (opciones.aviso.fichero != null) {
                const divFichero = documento.createElement('div');
                divFichero.setAttribute('data-confirmacion', 'fichero');
                const donde = opciones.aviso.donde || 'este aparato';
                divFichero.textContent = `Guardada en ${donde}: ${opciones.aviso.fichero}`;
                avisoDiv.append(divFichero);
            }
            nodos.push(avisoDiv);
        }
        if (false) {
            const dondeTexto = '';
            const nombrePartida = opciones.aviso.nombre;
            const frasePrincipal = nombrePartida
                ? `Partida «${nombrePartida}» guardada. La encontrarás en ${dondeTexto}.`
                : `Partida guardada. La encontrarás en ${dondeTexto}.`;

            avisoDiv.append(frasePrincipal);

            if (opciones.aviso.fichero) {
                const divFichero = documento.createElement('div');
                divFichero.setAttribute('data-confirmacion', 'fichero');
                divFichero.textContent = `Fichero: ${opciones.aviso.fichero}`;
                avisoDiv.append(divFichero);
            }
            nodos.push(avisoDiv);
        }

        const gridOpciones = documento.createElement('div');
        fijarClase(gridOpciones, 'grid-opciones-deshero');

        for (const item of (datosJuego.principales ?? [])) {
            const esActivo = item.estado === 'activo';
            if (esActivo) {
                const tarjeta = documento.createElement('a');
                tarjeta.setAttribute('role', 'button');
                fijarClase(tarjeta, 'tarjeta-opcion');
                tarjeta.setAttribute('data-acceso', item.id);
                tarjeta.setAttribute('data-accion', 'abrir-acceso');
                tarjeta.setAttribute('data-estado', 'activo');

                if (item.icono) {
                    const imgIcono = documento.createElement('img');
                    fijarClase(imgIcono, 'tarjeta-opcion-icono');
                    imgIcono.setAttribute('src', resolverIcono(item.icono));
                    imgIcono.setAttribute('width', '64');
                    imgIcono.setAttribute('height', '64');
                    imgIcono.setAttribute('alt', item.titulo || '');
                    tarjeta.append(imgIcono);
                }

                const textos = documento.createElement('div');
                fijarClase(textos, 'tarjeta-opcion-textos');

                const strongTitulo = documento.createElement('strong');
                fijarClase(strongTitulo, 'tarjeta-opcion-titulo');
                strongTitulo.textContent = item.titulo || '';
                textos.append(strongTitulo);

                const spanDesc = documento.createElement('span');
                fijarClase(spanDesc, 'tarjeta-opcion-desc');
                spanDesc.textContent = item.texto || '';

                if (item.id === 'continuar') {
                    spanDesc.setAttribute('data-campo', 'descripcion-continuar');
                    spanDesc.id = 'desc-partidas-deshero';
                    if (typeof opciones.resumenPartidas === 'function') {
                        Promise.resolve()
                            .then(() => opciones.resumenPartidas())
                            .then((res) => {
                                if (desmontado || !res) return;
                                if (res.n === 0) {
                                    spanDesc.textContent = item.texto_sin_partidas || item.texto || '';
                                } else if (res.n === 1) {
                                    const plantilla = item.texto_una_partida || item.texto || '';
                                    const nombre = res.ultima?.nombre ?? '';
                                    const ronda = res.ultima?.ronda ?? '';
                                    spanDesc.textContent = plantilla
                                        .replaceAll('{nombre}', nombre)
                                        .replaceAll('{ronda}', String(ronda));
                                } else if (res.n > 1) {
                                    const plantilla = item.texto_varias_partidas || item.texto || '';
                                    const nombre = res.ultima?.nombre ?? '';
                                    const ronda = res.ultima?.ronda ?? '';
                                    spanDesc.textContent = plantilla
                                        .replaceAll('{n}', String(res.n))
                                        .replaceAll('{nombre}', nombre)
                                        .replaceAll('{ronda}', String(ronda));
                                }
                            })
                            .catch(() => {
                                // En caso de fallo o retraso se conserva item.texto
                            });
                    }
                }

                textos.append(spanDesc);
                tarjeta.append(textos);

                tarjeta.addEventListener('click', (evento) => {
                    evento.preventDefault?.();
                    resolverNavegacion(opciones.navegar, item.destino);
                });

                gridOpciones.append(tarjeta);
            } else {
                // en_construccion
                const tarjeta = documento.createElement('div');
                fijarClase(tarjeta, 'tarjeta-opcion tarjeta-opcion-ancha');
                tarjeta.setAttribute('data-acceso', item.id);
                tarjeta.setAttribute('data-estado', 'en_construccion');
                tarjeta.setAttribute('aria-disabled', 'true');

                if (item.icono) {
                    const imgIcono = documento.createElement('img');
                    fijarClase(imgIcono, 'tarjeta-opcion-icono');
                    imgIcono.setAttribute('src', resolverIcono(item.icono));
                    imgIcono.setAttribute('width', '64');
                    imgIcono.setAttribute('height', '64');
                    imgIcono.setAttribute('alt', '');
                    imgIcono.setAttribute('aria-hidden', 'true');
                    tarjeta.append(imgIcono);
                }

                const textos = documento.createElement('div');
                fijarClase(textos, 'tarjeta-opcion-textos');

                const cintaBadge = documento.createElement('span');
                fijarClase(cintaBadge, 'cinta-badge');
                cintaBadge.textContent = 'En construcción';
                textos.append(cintaBadge);

                const strongTitulo = documento.createElement('strong');
                fijarClase(strongTitulo, 'tarjeta-opcion-titulo');
                strongTitulo.textContent = item.titulo || '';
                textos.append(strongTitulo);

                const spanDesc = documento.createElement('span');
                fijarClase(spanDesc, 'tarjeta-opcion-desc');
                spanDesc.textContent = item.texto || '';
                textos.append(spanDesc);

                const btnDesactivado = documento.createElement('button');
                btnDesactivado.type = 'button';
                fijarDesactivado(btnDesactivado, true);
                fijarClase(btnDesactivado, 'btn btn-secundario');
                btnDesactivado.textContent = 'Aún no se puede';
                textos.append(btnDesactivado);

                tarjeta.append(textos);
                gridOpciones.append(tarjeta);
            }
        }

        nodos.push(gridOpciones);

        const seccionAccesos = documento.createElement('div');
        fijarClase(seccionAccesos, 'seccion-accesos');

        const rotuloAccesos = documento.createElement('div');
        fijarClase(rotuloAccesos, 'rotulo-accesos');
        rotuloAccesos.textContent = 'También puedes…';
        seccionAccesos.append(rotuloAccesos);

        const filaAccesos = documento.createElement('div');
        fijarClase(filaAccesos, 'fila-accesos');

        for (const item of (datosJuego.pequenos ?? [])) {
            if (item.solo_desarrollo && !opciones.modoDesarrollo) {
                continue;
            }

            const esActivo = item.estado === 'activo';
            const btn = documento.createElement('button');
            btn.type = 'button';
            fijarClase(btn, 'btn-acceso');
            btn.setAttribute('data-acceso', item.id);

            if (item.id === 'piezas' || item.solo_desarrollo) {
                btn.id = 'acceso-piezas';
                btn.setAttribute('data-solo-desarrollo', 'true');
            }

            if (esActivo) {
                btn.setAttribute('data-accion', 'abrir-acceso');
                btn.setAttribute('data-estado', 'activo');
                btn.addEventListener('click', (evento) => {
                    evento.preventDefault?.();
                    resolverNavegacion(opciones.navegar, item.destino);
                });
            } else {
                btn.setAttribute('data-estado', 'en_construccion');
                fijarDesactivado(btn, true);
                btn.setAttribute('aria-disabled', 'true');
            }

            if (item.avatar) {
                const imgAvatar = documento.createElement('img');
                fijarClase(imgAvatar, 'btn-acceso-avatar');
                imgAvatar.setAttribute('src', resolverMiniatura(item.avatar));
                imgAvatar.setAttribute('width', '32');
                imgAvatar.setAttribute('height', '32');
                imgAvatar.setAttribute('alt', item.titulo || '');
                btn.append(imgAvatar);
            }

            const textos = documento.createElement('div');
            fijarClase(textos, 'btn-acceso-textos');

            if (!esActivo) {
                const cintaBadge = documento.createElement('span');
                fijarClase(cintaBadge, 'cinta-badge');
                cintaBadge.textContent = 'En construcción';
                textos.append(cintaBadge);
            }

            const spanTitulo = documento.createElement('span');
            fijarClase(spanTitulo, 'btn-acceso-titulo');
            spanTitulo.textContent = item.titulo || '';
            textos.append(spanTitulo);

            const spanSub = documento.createElement('span');
            fijarClase(spanSub, 'btn-acceso-sub');
            spanSub.textContent = item.texto || '';
            textos.append(spanSub);

            btn.append(textos);
            filaAccesos.append(btn);
        }

        seccionAccesos.append(filaAccesos);
        nodos.push(seccionAccesos);

        const pieJuego = documento.createElement('div');
        fijarClase(pieJuego, 'pie-version');
        const versionObjJuego = datos.version ?? (typeof opciones.version === 'object' ? opciones.version : null);
        const textoVersionJuego = formatearTextoVersion(versionObjJuego);
        if (textoVersionJuego) {
            pieJuego.setAttribute('data-zona', 'version');
            pieJuego.textContent = textoVersionJuego;
            nodos.push(pieJuego);
        } else if (datos.version === undefined) {
            cargarVersionJson(opciones).then((vObj) => {
                if (desmontado) return;
                const txt = formatearTextoVersion(vObj);
                if (txt) {
                    pieJuego.setAttribute('data-zona', 'version');
                    pieJuego.textContent = txt;
                    if (!pieJuego.parentNode && contenedor) {
                        contenedor.append(pieJuego);
                    }
                }
            }).catch(() => {});
        }

        contenedor.setAttribute('data-pantalla', 'juego');
        if (juegoId) contenedor.setAttribute('data-juego', juegoId);
        contenedor.replaceChildren(...nodos);
    }

    return {
        desmontar() {
            desmontado = true;
            contenedor.removeAttribute('data-juego');
            contenedor.replaceChildren();
        }
    };
}
