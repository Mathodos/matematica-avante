/* Sala de Conquistas - leitura dos títulos já registrados no Supabase */
(function () {
    "use strict";

    const trilho = document.getElementById("trilhoSessoesConquistas");
    const area = document.getElementById("areaSessoesConquistas");
    const botoesSessoes = Array.from(document.querySelectorAll(".botao-sessao"));
    const sessoes = Array.from(document.querySelectorAll(".sessao-conquistas"));
    const botoesFiltro = Array.from(document.querySelectorAll(".opcao-filtro-titulo"));
    const botaoFiltroTitulos = document.getElementById("botaoFiltroTitulos");
    const textoFiltroTitulos = document.getElementById("textoFiltroTitulos");
    const menuFiltrosTitulos = document.getElementById("menuFiltrosTitulos");
    const cabecalho = document.querySelector(".cabecalho-conquistas");

    let sessaoAtual = 0;
    let inicioToqueX = 0;
    let inicioToqueY = 0;
    let titulos = {};
    let descricoes = {};
    let conquistasUsuario = [];
    let moldurasDesbloqueadas = [];
    let filtroAtual = "todos";

    const catalogoMolduras = {
        bronze: {
            nome: "Bronze",
            raridade: "comum",
            classificacao: "Moldura · Comum",
            descricao: "Você concluiu 5 fases do Nível 1."
        },
        silver: {
            nome: "Prata",
            raridade: "comum",
            classificacao: "Moldura · Comum",
            descricao: "Você concluiu todas as fases do Nível 2."
        },
        gold: {
            nome: "Ouro",
            raridade: "raro",
            classificacao: "Moldura · Rara",
            descricao: "Você concluiu todas as fases do Nível 3."
        },
        crystal: {
            nome: "Cristalina Docente",
            raridade: "epico",
            classificacao: "Moldura · Épica",
            descricao: "Você conquistou o tipo de conta Professor."
        },
        darkness: {
            nome: "Aura das Trevas",
            raridade: "mitico",
            classificacao: "Moldura · Mítica",
            descricao: "Você venceu 50 desafios consecutivos."
        },
        blood: {
            nome: "Aura Sanguínea",
            raridade: "mitico",
            classificacao: "Moldura · Mítica",
            descricao: "Você perdeu 50 desafios consecutivos contra outros usuários e conquistou o título The Fallen."
        },
        celestial: {
            nome: "Aura Celestial",
            raridade: "divino",
            classificacao: "Moldura · Divina",
            descricao: "Você alcançou o nível 50 e desbloqueou uma moldura Divina."
        }
    };

    function escaparTexto(valor) {
        return String(valor == null ? "" : valor);
    }

    function formatarData(valor) {
        if (!valor) return "Data não disponível";
        const data = new Date(valor);
        if (Number.isNaN(data.getTime())) return "Data não disponível";
        return data.toLocaleDateString("pt-BR", {
            day: "2-digit",
            month: "long",
            year: "numeric"
        });
    }

    function atualizarSessao(indice, animar) {
        const proximoIndice = Math.max(0, Math.min(sessoes.length - 1, indice));
        sessaoAtual = proximoIndice;

        if (trilho) {
            trilho.style.transition = animar === false ? "none" : "";
            trilho.style.transform = "translateX(-" + (sessaoAtual * 100) + "%)";
            if (animar === false) {
                requestAnimationFrame(function () {
                    trilho.style.transition = "";
                });
            }
        }

        botoesSessoes.forEach(function (botao, i) {
            const ativo = i === sessaoAtual;
            botao.classList.toggle("ativo", ativo);
            if (ativo) {
                botao.setAttribute("aria-current", "page");
                botao.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
            } else {
                botao.removeAttribute("aria-current");
            }
        });

        sessoes.forEach(function (sessao, i) {
            sessao.setAttribute("aria-hidden", String(i !== sessaoAtual));
        });
    }

    botoesSessoes.forEach(function (botao) {
        botao.addEventListener("click", function () {
            atualizarSessao(Number(botao.dataset.sessao), true);
        });
    });

    document.querySelectorAll("[data-ir-sessao]").forEach(function (botao) {
        botao.addEventListener("click", function () {
            atualizarSessao(Number(botao.dataset.irSessao), true);
        });
    });

    if (area) {
        area.addEventListener("touchstart", function (evento) {
            const toque = evento.touches && evento.touches[0];
            if (!toque) return;
            inicioToqueX = toque.clientX;
            inicioToqueY = toque.clientY;
        }, { passive: true });

        area.addEventListener("touchend", function (evento) {
            const toque = evento.changedTouches && evento.changedTouches[0];
            if (!toque) return;
            const diferencaX = toque.clientX - inicioToqueX;
            const diferencaY = toque.clientY - inicioToqueY;

            if (Math.abs(diferencaX) < 55 || Math.abs(diferencaX) < Math.abs(diferencaY) * 1.25) return;
            atualizarSessao(sessaoAtual + (diferencaX < 0 ? 1 : -1), true);
        }, { passive: true });
    }

    // Atualização por gesto iniciado no cabeçalho, sem interferir nos botões.
    if (cabecalho) {
        let toqueInicialY = 0;
        let toqueInicialX = 0;
        let puxandoParaAtualizar = false;
        const distanciaAtualizacao = 85;

        cabecalho.addEventListener("touchstart", function (evento) {
            if (!evento.touches || evento.touches.length !== 1) return;
            if (evento.target.closest("a, button")) return;
            toqueInicialY = evento.touches[0].clientY;
            toqueInicialX = evento.touches[0].clientX;
            puxandoParaAtualizar = toqueInicialY <= 90;
            cabecalho.dataset.estadoAtualizacao = puxandoParaAtualizar ? "puxe" : "";
        }, { passive: true });

        cabecalho.addEventListener("touchmove", function (evento) {
            if (!puxandoParaAtualizar || !evento.touches || evento.touches.length !== 1) return;
            const diferencaY = evento.touches[0].clientY - toqueInicialY;
            const diferencaX = evento.touches[0].clientX - toqueInicialX;
            if (diferencaY < 0 || Math.abs(diferencaX) > Math.abs(diferencaY)) {
                puxandoParaAtualizar = false;
                cabecalho.dataset.estadoAtualizacao = "";
                return;
            }
            cabecalho.dataset.estadoAtualizacao = diferencaY >= distanciaAtualizacao ? "solte" : "puxe";
        }, { passive: true });

        function finalizarGestoAtualizacao() {
            if (!puxandoParaAtualizar) return;
            const deveAtualizar = cabecalho.dataset.estadoAtualizacao === "solte";
            puxandoParaAtualizar = false;
            cabecalho.dataset.estadoAtualizacao = "";
            if (deveAtualizar) {
                cabecalho.dataset.estadoAtualizacao = "atualizando";
                window.location.reload();
            }
        }

        cabecalho.addEventListener("touchend", finalizarGestoAtualizacao, { passive: true });
        cabecalho.addEventListener("touchcancel", function () {
            puxandoParaAtualizar = false;
            cabecalho.dataset.estadoAtualizacao = "";
        }, { passive: true });
    }

    function criarElemento(tag, classe, texto) {
        const elemento = document.createElement(tag);
        if (classe) elemento.className = classe;
        if (texto != null) elemento.textContent = texto;
        return elemento;
    }

    function obterClasseRaridade(raridade) {
        const valor = String(raridade || "comum").toLowerCase();
        return "raridade-" + valor;
    }

    function criarCardTitulo(chave, titulo, desbloqueado, registro) {
        const card = criarElemento("article", "card-titulo-conquista" + (desbloqueado ? "" : " bloqueado"));
        card.dataset.raridade = String(titulo.raridade || "comum").toLowerCase();

        const topo = criarElemento("div", "card-titulo-topo");
        const raridade = criarElemento("span", "titulo-raridade " + obterClasseRaridade(titulo.raridade), titulo.classificacao || "Comum");
        const icone = criarElemento("span", "icone-card-conquista");
        icone.textContent = desbloqueado ? "◆" : "◇";
        topo.append(raridade, icone);

        const nome = criarElemento("strong", "titulo-nome", titulo.nome || chave);
        const descricao = criarElemento("p", "", descricoes[chave] || "Requisito de conquista registrado no catálogo.");

        const estado = criarElemento("span", "estado-titulo" + (desbloqueado ? " desbloqueado" : ""));
        estado.textContent = desbloqueado ? "Desbloqueado" : "Ainda não conquistado";

        if (desbloqueado && registro && registro.unlocked_at) {
            const data = criarElemento("span", "card-conquista-data", "Conquistado em " + formatarData(registro.unlocked_at));
            card.append(topo, nome, descricao, estado, data);
        } else {
            card.append(topo, nome, descricao, estado);
        }

        return card;
    }

    function renderizarResumo() {
        const total = Object.keys(titulos).length + Object.keys(catalogoMolduras).length;
        const desbloqueados = conquistasUsuario.length + moldurasDesbloqueadas.length;
        const bloqueados = Math.max(0, total - desbloqueados);
        const percentual = total ? Math.round((desbloqueados / total) * 100) : 0;

        const totalDesbloqueados = document.getElementById("totalTitulosDesbloqueados");
        const totalBloqueados = document.getElementById("totalTitulosBloqueados");
        const textoProgresso = document.getElementById("textoProgressoTitulos");
        const barra = document.getElementById("barraProgressoTitulos");
        const preenchimento = document.getElementById("preenchimentoProgressoTitulos");

        if (totalDesbloqueados) totalDesbloqueados.textContent = String(desbloqueados);
        if (totalBloqueados) totalBloqueados.textContent = String(bloqueados);
        if (textoProgresso) textoProgresso.textContent = percentual + "%";
        if (barra) barra.setAttribute("aria-valuenow", String(percentual));
        if (preenchimento) preenchimento.style.width = percentual + "%";

        const resumo = document.getElementById("resumoConquistas");
        if (resumo) resumo.textContent = desbloqueados + " de " + total + " conquistas desbloqueadas, incluindo títulos e molduras.";

        const recentes = document.getElementById("conquistasRecentes");
        if (recentes) {
            recentes.replaceChildren();
            const ultimas = conquistasUsuario.slice(0, 3);
            if (!ultimas.length) {
                recentes.appendChild(criarElemento("p", "estado-vazio", "Você ainda não desbloqueou títulos. Suas próximas conquistas aparecerão aqui."));
            } else {
                ultimas.forEach(function (registro) {
                    const titulo = titulos[registro.achievement_key];
                    if (!titulo) return;
                    const card = criarElemento("article", "card-recente-conquista");
                    const icone = criarElemento("span", "icone-card-conquista", "◆");
                    const conteudo = criarElemento("div", "");
                    conteudo.append(
                        criarElemento("strong", "", titulo.nome),
                        criarElemento("p", "", formatarData(registro.unlocked_at))
                    );
                    card.append(icone, conteudo);
                    recentes.appendChild(card);
                });
            }
        }
    }

    function renderizarConquistas() {
        const lista = document.getElementById("listaConquistasDesbloqueadas");
        if (!lista) return;
        lista.replaceChildren();

        if (!conquistasUsuario.length && !moldurasDesbloqueadas.length) {
            lista.appendChild(criarElemento("p", "estado-vazio", "Nenhuma conquista ou moldura desbloqueada foi encontrada para esta conta."));
            return;
        }

        conquistasUsuario.forEach(function (registro) {
            const titulo = titulos[registro.achievement_key];
            if (!titulo) return;

            const card = criarElemento("article", "card-conquista");
            const topo = criarElemento("div", "card-conquista-topo");
            topo.append(
                criarElemento("span", "titulo-raridade " + obterClasseRaridade(titulo.raridade), titulo.classificacao || "Comum"),
                criarElemento("span", "card-conquista-data", formatarData(registro.unlocked_at))
            );
            card.append(
                topo,
                criarElemento("strong", "", titulo.nome),
                criarElemento("p", "", descricoes[registro.achievement_key] || "Conquista desbloqueada.")
            );
            lista.appendChild(card);
        });

        moldurasDesbloqueadas.forEach(function (chave) {
            const moldura = catalogoMolduras[chave];
            if (!moldura) return;

            const card = criarElemento("article", "card-conquista");
            const topo = criarElemento("div", "card-conquista-topo");
            topo.append(
                criarElemento("span", "titulo-raridade " + obterClasseRaridade(moldura.raridade), moldura.classificacao),
                criarElemento("span", "card-conquista-data", "Moldura desbloqueada")
            );
            card.append(
                topo,
                criarElemento("strong", "", moldura.nome),
                criarElemento("p", "", moldura.descricao)
            );
            lista.appendChild(card);
        });
    }

    function renderizarTitulos() {
        const galeria = document.getElementById("galeriaTitulos");
        if (!galeria) return;
        galeria.replaceChildren();

        Object.keys(titulos).forEach(function (chave) {
            const titulo = titulos[chave];
            const raridade = String(titulo.raridade || "comum").toLowerCase();
            if (filtroAtual !== "todos" && filtroAtual !== raridade) return;

            const registro = conquistasUsuario.find(function (item) {
                return item.achievement_key === chave;
            });
            galeria.appendChild(criarCardTitulo(chave, titulo, Boolean(registro), registro));
        });

        if (!galeria.children.length) {
            galeria.appendChild(criarElemento("p", "estado-vazio", "Nenhum título encontrado nesta raridade."));
        }
    }

    if (botaoFiltroTitulos && menuFiltrosTitulos) {
        botaoFiltroTitulos.addEventListener("click", function () {
            const aberto = botaoFiltroTitulos.getAttribute("aria-expanded") === "true";
            menuFiltrosTitulos.hidden = aberto;
            botaoFiltroTitulos.setAttribute("aria-expanded", String(!aberto));
        });

        botoesFiltro.forEach(function (botao) {
            botao.addEventListener("click", function () {
                filtroAtual = botao.dataset.filtro || "todos";
                botoesFiltro.forEach(function (item) {
                    const ativo = item === botao;
                    item.classList.toggle("ativo", ativo);
                    item.setAttribute("aria-pressed", String(ativo));
                });
                if (textoFiltroTitulos) {
                    textoFiltroTitulos.textContent = botao.textContent.trim();
                }
                menuFiltrosTitulos.hidden = true;
                botaoFiltroTitulos.setAttribute("aria-expanded", "false");
                renderizarTitulos();
            });
        });

        document.addEventListener("click", function (evento) {
            if (!evento.target.closest(".filtros-titulos")) {
                menuFiltrosTitulos.hidden = true;
                botaoFiltroTitulos.setAttribute("aria-expanded", "false");
            }
        });

        document.addEventListener("keydown", function (evento) {
            if (evento.key === "Escape" && !menuFiltrosTitulos.hidden) {
                menuFiltrosTitulos.hidden = true;
                botaoFiltroTitulos.setAttribute("aria-expanded", "false");
                botaoFiltroTitulos.focus();
            }
        });
    }

    async function carregarSalaConquistas() {
        titulos = window.MA_TITULOS_CONQUISTAS || {};
        descricoes = window.MA_DESCRICOES_TITULOS_CONQUISTAS || {};

        if (!window.supabase || !window.supabase.createClient || typeof supabaseClient === "undefined" || !supabaseClient) {
            mostrarFalha("Não foi possível conectar ao serviço de conquistas.");
            return;
        }

        try {
            const resultadoUsuario = await supabaseClient.auth.getUser();
            const usuario = resultadoUsuario.data && resultadoUsuario.data.user;
            if (resultadoUsuario.error || !usuario) {
                mostrarFalha("Não foi possível identificar sua conta. Entre novamente para consultar suas conquistas.");
                return;
            }

            const [resultadoTitulos, resultadoMolduras] = await Promise.all([
                supabaseClient
                    .from("user_achievements")
                    .select("achievement_key, unlocked_at")
                    .eq("user_id", usuario.id)
                    .order("unlocked_at", { ascending: false }),
                supabaseClient.rpc("ma_get_my_profile_frame_unlocks")
            ]);

            if (resultadoTitulos.error) throw resultadoTitulos.error;
            if (resultadoMolduras.error) throw resultadoMolduras.error;

            const chavesValidas = new Set(Object.keys(titulos));
            conquistasUsuario = (resultadoTitulos.data || []).filter(function (item) {
                return chavesValidas.has(item.achievement_key);
            });
            moldurasDesbloqueadas = Array.from(new Set(
                (Array.isArray(resultadoMolduras.data) ? resultadoMolduras.data : [])
                    .filter(function (chave) {
                        return Object.prototype.hasOwnProperty.call(catalogoMolduras, chave);
                    })
            ));

            renderizarResumo();
            renderizarConquistas();
            renderizarTitulos();

            if (window.lucide && typeof window.lucide.createIcons === "function") {
                window.lucide.createIcons();
            }
        } catch (erro) {
            console.error("Erro ao carregar a Sala de Conquistas:", erro);
            mostrarFalha("Não foi possível carregar suas conquistas agora. Tente novamente mais tarde.");
        }
    }

    function mostrarFalha(mensagem) {
        ["conquistasRecentes", "listaConquistasDesbloqueadas", "galeriaTitulos"].forEach(function (id) {
            const elemento = document.getElementById(id);
            if (elemento) {
                elemento.replaceChildren(criarElemento("p", "estado-vazio", mensagem));
            }
        });
        const resumo = document.getElementById("resumoConquistas");
        if (resumo) resumo.textContent = "Dados indisponíveis.";
        const texto = document.getElementById("textoProgressoTitulos");
        if (texto) texto.textContent = "—";
    }

    botoesFiltro.forEach(function (botao) {
        botao.setAttribute("aria-pressed", String(botao.classList.contains("ativo")));
    });

    atualizarSessao(0, false);
    carregarSalaConquistas();
})();
