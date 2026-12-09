export const identidad = 'B';

function crearElemento(raiz, tag, texto) {
    const doc = raiz?.ownerDocument ?? raiz?.parentNode?.ownerDocument ?? globalThis.document;
    let elem;
    if (typeof doc?.createElement === 'function') {
        elem = doc.createElement(tag);
    } else if (typeof raiz?.constructor === 'function' && raiz.constructor !== Object && raiz.constructor.name !== 'Object') {
        try {
            elem = new raiz.constructor(tag);
        } catch {}
    }
    if (!elem) {
        elem = {
            tagName: String(tag).toUpperCase(),
            children: [],
            className: '',
            hidden: false,
            _texto: '',
            _atributos: new Map(),
            setAttribute(k, v) { this._atributos.set(k, String(v)); },
            getAttribute(k) { return this._atributos.get(k) ?? null; },
            removeAttribute(k) { this._atributos.delete(k); },
            append(...hijos) {
                for (const h of hijos) {
                    if (typeof h === 'string') this._texto += h;
                    else this.children.push(h);
                }
            },
            replaceChildren(...hijos) {
                this.children = [];
                this._texto = '';
                this.append(...hijos);
            },
            get textContent() {
                return this._texto + this.children.map(c => c.textContent).join('');
            },
            set textContent(v) {
                this.children = [];
                this._texto = String(v);
            }
        };
    }
    if (doc && !elem.ownerDocument) {
        elem.ownerDocument = doc;
    }
    if (texto !== undefined) {
        elem.textContent = texto;
    }
    return elem;
}

export function montar(raiz, ctx) {
    const contenedor = crearElemento(raiz, 'div');
    contenedor.setAttribute('data-dados', identidad);

    const titulo = crearElemento(raiz, 'h3', `Dados ${identidad}`);
    const avisoPedida = crearElemento(raiz, 'p');
    avisoPedida.hidden = true;
    avisoPedida.textContent = '';

    const lista = crearElemento(raiz, 'ul');

    contenedor.append(titulo, avisoPedida, lista);
    raiz.append(contenedor);

    const desuscribir = ctx.suscribir('eventos_emitidos', (eventos) => {
        if (!Array.isArray(eventos)) return;
        for (const ev of eventos) {
            if (ev?.tipo === 'tirada_pedida') {
                avisoPedida.hidden = false;
                avisoPedida.textContent = 'Introduce los dados';
            } else if (ev?.tipo === 'tirada') {
                avisoPedida.hidden = true;
                avisoPedida.textContent = '';
                const li = crearElemento(raiz, 'li');
                const textoResumen = ev.resumen ? (typeof ev.resumen === 'object' ? JSON.stringify(ev.resumen) : String(ev.resumen)) : '';
                const textoDados = Array.isArray(ev.dados)
                    ? ev.dados.map(d => (typeof d === 'object' && d !== null ? (d.cara ?? d.valor ?? JSON.stringify(d)) : String(d))).join(', ')
                    : '';
                li.textContent = textoResumen || textoDados || 'tirada';
                lista.append(li);
            }
        }
    });

    return {
        desmontar() {
            try { desuscribir?.(); } catch {}
            if (typeof contenedor.remove === 'function') {
                contenedor.remove();
            } else if (raiz?.children) {
                const restantes = raiz.children.filter(hijo => hijo !== contenedor);
                if (typeof raiz.replaceChildren === 'function') {
                    raiz.replaceChildren(...restantes);
                } else {
                    raiz.children = restantes;
                }
            }
        }
    };
}
