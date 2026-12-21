(function () {
    const parametros = new URLSearchParams(window.location.search);
    const username = (parametros.get("usuario") || "").trim().replace(/^@/, "").toLowerCase();
    const mensagemInicial = (parametros.get("mensagem") || "").trim().slice(0, 4000);
    const contatoIdParam = (parametros.get("contato") || "").trim();
    const contatoPorId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(contatoIdParam);
    const avatarContato = document.getElementById("avatarContato");
    const nomeContato = document.getElementById("nomeContato");
    nomeContato.addEventListener("contextmenu", function(event) {
        event.preventDefault();
    });
    const usernameContato = document.getElementById("usernameContato");
    const estado = document.getElementById("estadoConversa");
    const containerConversa = document.querySelector(".conversa-container");
    const lista = document.getElementById("listaMensagens");
    const cabecalhoConversa = document.querySelector(".conversa-cabecalho");
    const barraSelecaoMensagens = document.getElementById("barraSelecaoMensagens");
    const contadorMensagensSelecionadas = document.getElementById("contadorMensagensSelecionadas");
    const botaoCancelarSelecao = document.getElementById("botaoCancelarSelecao");
    const botaoCopiarMensagens = document.getElementById("botaoCopiarMensagens");
    const botaoApagarMensagens = document.getElementById("botaoApagarMensagens");
    const modalAcoesSelecao = document.getElementById("modalAcoesSelecao");
    const textoAcoesSelecao = document.getElementById("textoAcoesSelecao");
    const botaoApagarSelecaoMim = document.getElementById("botaoApagarSelecaoMim");
    const botaoApagarSelecaoTodos = document.getElementById("botaoApagarSelecaoTodos");
    const botaoCancelarAcoesSelecao = document.getElementById("botaoCancelarAcoesSelecao");
    const formulario = document.getElementById("formMensagem");
    const campo = document.getElementById("campoMensagem");
    const botaoEnviar = document.getElementById("enviarMensagem");
    const DEV_PRINCIPAL_ID = "356e82f3-2ad0-4932-bc2c-e328bc7066d2";
    let usuarioAtual = null;
    let usuarioAtualEhDev = false;
    let conversaId = null;
    let contatoId = null;
    let somenteLeitura = false;
    let contatoBloqueouUsuario = false;
    let bloqueadoPorMim = false;
    let contatoEhDev = false;
    const botaoOpcoesConversa = document.getElementById("botaoOpcoesConversa");
    const menuOpcoesConversa = document.getElementById("menuOpcoesConversa");
    const botaoBloquearContato = document.getElementById("botaoBloquearContato");
    const botaoLimparChat = document.getElementById("botaoLimparChat");
    const botaoMaisConversa = document.getElementById("botaoMaisConversa");
    const botaoVoltarMais = document.getElementById("botaoVoltarMais");
    const botaoPlanoDeFundo = document.getElementById("botaoPlanoDeFundo");
    const modalFundoConversa = document.getElementById("modalFundoConversa");
    const arquivoFundoConversa = document.getElementById("arquivoFundoConversa");
    const previaFundoConversa = document.getElementById("previaFundoConversa");
    const fecharFundoConversa = document.getElementById("fecharFundoConversa");
    const aplicarFundoConversa = document.getElementById("aplicarFundoConversa");
    const removerFundoConversa = document.getElementById("removerFundoConversa");
    const CHAT_BACKGROUND_BUCKET = "chat-backgrounds";
    let caminhoFundoConversa = null;
    let urlFundoConversa = null;
    const CHAVE_FUNDO_GLOBAL = "global";
    let urlPreviaFundoTemporaria = null;
    let canalMensagens = null;
    const mensagensRenderizadas = new Set();
    const mensagensOcultasPendentes = new Set();
    let carregandoHistorico = false;
    let mensagensPendentes = [];
    const reacoesPorMensagem = new Map();
    let mensagemAlvoReacao = null;
    let emojisRecentes = [];
    let categoriaEmojiAtiva = "Recentes";
    const mensagensComReacaoPendente = new Set();
    let indiceEmojis = null;
    let categoriasEmojisPreparadas = false;


    function mostrarEstado(texto, erro) {
        estado.textContent = texto;
        estado.classList.toggle("erro", Boolean(erro));
        estado.hidden = false;
        lista.hidden = true;
        formulario.hidden = true;
    }

    function atualizarMenuBloqueio() {
        if (!botaoBloquearContato) return;
        const semAcaoDisponivel = contatoEhDev && !bloqueadoPorMim;
        botaoBloquearContato.hidden = semAcaoDisponivel;
        if (botaoOpcoesConversa) {
            botaoOpcoesConversa.hidden = false;
            botaoOpcoesConversa.setAttribute("aria-expanded", "false");
        }
        if (menuOpcoesConversa) menuOpcoesConversa.hidden = true;
        mostrarPainelPrincipalMenu();
        const texto = botaoBloquearContato.querySelector("span");
        if (texto) texto.textContent = bloqueadoPorMim ? "Desbloquear usuário" : "Bloquear usuário";
        botaoBloquearContato.setAttribute("aria-label", bloqueadoPorMim ? "Desbloquear usuário" : "Bloquear usuário");
        const icone = botaoBloquearContato.querySelector("i");
        if (icone) icone.setAttribute("data-lucide", bloqueadoPorMim ? "user-round-check" : "ban");
        if (window.lucide) window.lucide.createIcons();
    }

    async function executarAcaoBloqueio() {
        if (!contatoId || !botaoBloquearContato) return;
        const desbloquear = bloqueadoPorMim;
        if (!desbloquear && contatoEhDev) {
            window.alert("Contas DEV não podem ser bloqueadas.");
            return;
        }
        const confirmacao = desbloquear
            ? "Desbloquear este usuário? A conversa poderá voltar a funcionar conforme as regras de amizade."
            : "Bloquear este usuário? O histórico será preservado, mas nenhum dos dois poderá enviar novas mensagens enquanto o bloqueio estiver ativo.";
        if (!window.confirm(confirmacao)) return;

        botaoBloquearContato.disabled = true;
        try {
            const { error } = await supabaseClient.rpc(
                desbloquear ? "unblock_chat_user" : "block_chat_user",
                { p_contact_id: contatoId }
            );
            if (error) throw error;

            if (canalMensagens) {
                await canalMensagens.send({
                    type: "broadcast",
                    event: "chat_block_changed",
                    payload: { target_user_id: contatoId }
                });
            }
            window.location.reload();
        } catch (erro) {
            console.error("Erro ao alterar bloqueio da conversa:", erro);
            window.alert(erro.message || "Não foi possível alterar o bloqueio.");
            botaoBloquearContato.disabled = false;
        }
    }

    function mostrarPainelPrincipalMenu() {
        if (menuOpcoesConversa) menuOpcoesConversa.classList.remove("submenu-aberto");
        if (botaoMaisConversa) botaoMaisConversa.setAttribute("aria-expanded", "false");
    }

    function fecharMenuOpcoesConversa() {
        if (menuOpcoesConversa) menuOpcoesConversa.hidden = true;
        if (botaoOpcoesConversa) botaoOpcoesConversa.setAttribute("aria-expanded", "false");
        mostrarPainelPrincipalMenu();
    }

    if (menuOpcoesConversa) {
        menuOpcoesConversa.addEventListener("pointerdown", function(event) {
            if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
            const botao = event.target.closest("button");
            if (!botao || botao.disabled) return;
            botao.classList.remove("toque-destaque");
            void botao.offsetWidth;
            botao.classList.add("toque-destaque");
        });

        menuOpcoesConversa.addEventListener("animationend", function(event) {
            if (event.animationName === "conversa-menu-toque") {
                event.target.classList.remove("toque-destaque");
            }
        });
    }

    if (botaoOpcoesConversa && menuOpcoesConversa) {
        botaoOpcoesConversa.addEventListener("click", function(event) {
            event.stopPropagation();
            const vaiAbrir = menuOpcoesConversa.hidden;
            if (vaiAbrir) {
                mostrarPainelPrincipalMenu();
            }
            menuOpcoesConversa.hidden = !vaiAbrir;
            botaoOpcoesConversa.setAttribute("aria-expanded", String(vaiAbrir));
        });
        document.addEventListener("click", function(event) {
            if (!menuOpcoesConversa.contains(event.target) && !botaoOpcoesConversa.contains(event.target)) {
                fecharMenuOpcoesConversa();
            }
        });
        document.addEventListener("keydown", function(event) {
            if (event.key === "Escape") fecharMenuOpcoesConversa();
        });
    }

    if (botaoMaisConversa && menuOpcoesConversa) {
        botaoMaisConversa.addEventListener("click", function() {
            menuOpcoesConversa.classList.add("submenu-aberto");
            botaoMaisConversa.setAttribute("aria-expanded", "true");
        });
    }

    if (botaoVoltarMais) {
        botaoVoltarMais.addEventListener("click", mostrarPainelPrincipalMenu);
    }
    function fecharModalFundoConversa() {
        if (modalFundoConversa) modalFundoConversa.hidden = true;
        if (urlPreviaFundoTemporaria) {
            URL.revokeObjectURL(urlPreviaFundoTemporaria);
            urlPreviaFundoTemporaria = null;
        }
        if (arquivoFundoConversa) arquivoFundoConversa.value = "";
        if (previaFundoConversa) {
            previaFundoConversa.removeAttribute("src");
            previaFundoConversa.hidden = true;
        }
        if (aplicarFundoConversa) {
            aplicarFundoConversa.disabled = true;
            aplicarFundoConversa.textContent = "Aplicar foto";
        }
    }

    function abrirModalFundoConversa() {
        if (!modalFundoConversa || !usuarioAtual || !conversaId) {
            window.alert("Aguarde o carregamento da conversa para personalizar o fundo.");
            return;
        }
        if (arquivoFundoConversa) arquivoFundoConversa.value = "";
        if (previaFundoConversa) {
            if (urlFundoConversa) {
                previaFundoConversa.src = urlFundoConversa;
                previaFundoConversa.hidden = false;
            } else {
                previaFundoConversa.removeAttribute("src");
                previaFundoConversa.hidden = true;
            }
        }
        if (removerFundoConversa) removerFundoConversa.hidden = !caminhoFundoConversa;
        if (aplicarFundoConversa) aplicarFundoConversa.disabled = true;
        modalFundoConversa.hidden = false;
        fecharMenuOpcoesConversa();
        fecharFundoConversa?.focus();
    }

    async function carregarFundoConversa() {
        if (!usuarioAtual || !conversaId) return;
        const { data, error } = await supabaseClient
            .from("user_settings")
            .select("chat_backgrounds")
            .eq("user_id", usuarioAtual.id)
            .maybeSingle();
        if (error) throw error;

        const preferencias = data?.chat_backgrounds || {};
        if (Object.prototype.hasOwnProperty.call(preferencias, CHAVE_FUNDO_GLOBAL)) {
            caminhoFundoConversa = typeof preferencias[CHAVE_FUNDO_GLOBAL] === "string"
                ? preferencias[CHAVE_FUNDO_GLOBAL]
                : null;
        } else {
            // Migra automaticamente o fundo antigo desta conversa para a preferência global.
            caminhoFundoConversa = typeof preferencias[conversaId] === "string"
                ? preferencias[conversaId]
                : null;
            if (caminhoFundoConversa) await salvarCaminhoFundoConversa(caminhoFundoConversa);
        }
        if (!caminhoFundoConversa) {
            aplicarUrlFundoConversa(null);
            return;
        }

        const { data: urlData, error: urlError } = await supabaseClient.storage
            .from(CHAT_BACKGROUND_BUCKET)
            .createSignedUrl(caminhoFundoConversa, 3600);
        if (urlError) throw urlError;
        aplicarUrlFundoConversa(urlData.signedUrl);
    }

    function aplicarUrlFundoConversa(url) {
        urlFundoConversa = url;
        if (containerConversa) {
            containerConversa.style.backgroundImage = url ? 'url("' + url.replace(/["\\\\]/g, "") + '")' : "none";
            containerConversa.classList.toggle("conversa-com-fundo-personalizado", Boolean(url));
        }
        document.body.style.backgroundImage = "none";
        document.body.classList.remove("conversa-com-fundo-personalizado");
        lista.style.backgroundImage = "none";
        lista.classList.remove("conversa-com-fundo-personalizado");
    }

    async function salvarCaminhoFundoConversa(novoCaminho) {
        const { data, error: leituraErro } = await supabaseClient
            .from("user_settings")
            .select("chat_backgrounds")
            .eq("user_id", usuarioAtual.id)
            .maybeSingle();
        if (leituraErro) throw leituraErro;

        const preferencias = { ...(data?.chat_backgrounds || {}) };
        preferencias[CHAVE_FUNDO_GLOBAL] = novoCaminho || null;

        const { error } = await supabaseClient
            .from("user_settings")
            .upsert({
                user_id: usuarioAtual.id,
                chat_backgrounds: preferencias
            }, { onConflict: "user_id" });
        if (error) throw error;
    }

    function gerarIdArquivoFundo() {
        if (window.crypto && typeof window.crypto.randomUUID === "function") {
            return window.crypto.randomUUID();
        }
        return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function(caractere) {
            const aleatorio = Math.random() * 16 | 0;
            return (caractere === "x" ? aleatorio : (aleatorio & 3 | 8)).toString(16);
        });
    }

    if (botaoPlanoDeFundo) {
        botaoPlanoDeFundo.addEventListener("click", function() {
            window.setTimeout(abrirModalFundoConversa, 220);
        });
    }

    if (arquivoFundoConversa) {
        arquivoFundoConversa.addEventListener("change", function() {
            const arquivo = arquivoFundoConversa.files?.[0];
            if (urlPreviaFundoTemporaria) URL.revokeObjectURL(urlPreviaFundoTemporaria);
            urlPreviaFundoTemporaria = null;
            aplicarFundoConversa.disabled = true;

            if (!arquivo) return;
            const tiposPermitidos = ["image/jpeg", "image/png", "image/webp"];
            if (!tiposPermitidos.includes(arquivo.type)) {
                window.alert("Escolha uma imagem JPEG, PNG ou WebP.");
                arquivoFundoConversa.value = "";
                return;
            }
            if (arquivo.size > 5 * 1024 * 1024) {
                window.alert("A imagem deve ter no máximo 5 MB.");
                arquivoFundoConversa.value = "";
                return;
            }

            urlPreviaFundoTemporaria = URL.createObjectURL(arquivo);
            previaFundoConversa.src = urlPreviaFundoTemporaria;
            previaFundoConversa.hidden = false;
            aplicarFundoConversa.disabled = false;
        });
    }

    if (fecharFundoConversa) {
        fecharFundoConversa.addEventListener("click", fecharModalFundoConversa);
    }
    if (modalFundoConversa) {
        modalFundoConversa.addEventListener("click", function(event) {
            if (event.target === modalFundoConversa) fecharModalFundoConversa();
        });
        document.addEventListener("keydown", function(event) {
            if (event.key === "Escape" && !modalFundoConversa.hidden) fecharModalFundoConversa();
        });
    }

    if (aplicarFundoConversa) {
        aplicarFundoConversa.addEventListener("click", async function() {
            const arquivo = arquivoFundoConversa?.files?.[0];
            if (!arquivo || !usuarioAtual || !conversaId) return;

            aplicarFundoConversa.disabled = true;
            aplicarFundoConversa.textContent = "Salvando...";
            const extensao = arquivo.type === "image/jpeg" ? "jpg" : arquivo.type === "image/png" ? "png" : "webp";
            const novoCaminho = usuarioAtual.id + "/global/background-" + gerarIdArquivoFundo() + "." + extensao;
            const caminhoAnterior = caminhoFundoConversa;

            try {
                const { error: uploadError } = await supabaseClient.storage
                    .from(CHAT_BACKGROUND_BUCKET)
                    .upload(novoCaminho, arquivo, {
                        contentType: arquivo.type,
                        cacheControl: "3600",
                        upsert: false
                    });
                if (uploadError) throw uploadError;

                try {
                    await salvarCaminhoFundoConversa(novoCaminho);
                } catch (erroPreferencia) {
                    await supabaseClient.storage.from(CHAT_BACKGROUND_BUCKET).remove([novoCaminho]);
                    throw erroPreferencia;
                }

                caminhoFundoConversa = novoCaminho;
                const { data: urlData, error: urlError } = await supabaseClient.storage
                    .from(CHAT_BACKGROUND_BUCKET)
                    .createSignedUrl(novoCaminho, 3600);
                if (urlError) throw urlError;
                aplicarUrlFundoConversa(urlData.signedUrl);

                if (caminhoAnterior) {
                    const { error: remocaoErro } = await supabaseClient.storage
                        .from(CHAT_BACKGROUND_BUCKET)
                        .remove([caminhoAnterior]);
                    if (remocaoErro) console.warn("Não foi possível remover o fundo anterior:", remocaoErro);
                }
                fecharModalFundoConversa();
            } catch (erro) {
                console.error("Erro ao salvar plano de fundo:", erro);
                window.alert(erro.message || "Não foi possível salvar o plano de fundo.");
                aplicarFundoConversa.disabled = false;
                aplicarFundoConversa.textContent = "Aplicar foto";
            }
        });
    }

    if (removerFundoConversa) {
        removerFundoConversa.addEventListener("click", async function() {
            if (!caminhoFundoConversa || !usuarioAtual) return;
            removerFundoConversa.disabled = true;
            try {
                const caminhoAnterior = caminhoFundoConversa;
                await salvarCaminhoFundoConversa(null);
                caminhoFundoConversa = null;
                aplicarUrlFundoConversa(null);
                const { error } = await supabaseClient.storage
                    .from(CHAT_BACKGROUND_BUCKET)
                    .remove([caminhoAnterior]);
                if (error) console.warn("Não foi possível remover o arquivo do fundo:", error);
                fecharModalFundoConversa();
            } catch (erro) {
                console.error("Erro ao restaurar fundo original:", erro);
                window.alert(erro.message || "Não foi possível restaurar o fundo original.");
            } finally {
                removerFundoConversa.disabled = false;
            }
        });
    }

    if (botaoBloquearContato) {
        botaoBloquearContato.addEventListener("click", function() {
            window.setTimeout(function() {
                fecharMenuOpcoesConversa();
                executarAcaoBloqueio();
            }, 220);
        });
    }
    if (botaoLimparChat) {
        botaoLimparChat.addEventListener("click", async function() {
            await new Promise(resolve => window.setTimeout(resolve, 220));
            fecharMenuOpcoesConversa();

            if (!contatoId) {
                window.alert("Não foi possível identificar esta conversa.");
                return;
            }

            if (!window.confirm("Limpar toda a conversa para você? As mensagens continuarão visíveis para a outra pessoa.")) {
                return;
            }

            botaoLimparChat.disabled = true;
            try {
                const { error } = await supabaseClient.rpc(
                    "hide_all_chat_messages_for_me",
                    { p_contact_id: contatoId }
                );
                if (error) throw error;

                await carregarMensagens();
                window.alert("Toda a conversa foi limpa para você.");
            } catch (erro) {
                console.error("Erro ao limpar conversa:", erro);
                window.alert(erro.message || "Não foi possível limpar a conversa.");
            } finally {
                botaoLimparChat.disabled = false;
            }
        });
    }

    function obterChaveDataMensagem(data) {
        const dataMensagem = new Date(data);
        if (Number.isNaN(dataMensagem.getTime())) return null;
        return [
            dataMensagem.getFullYear(),
            String(dataMensagem.getMonth() + 1).padStart(2, "0"),
            String(dataMensagem.getDate()).padStart(2, "0")
        ].join("-");
    }

    function formatarMarcadorDataMensagem(data) {
        const dataMensagem = new Date(data);
        const hoje = new Date();
        hoje.setHours(0, 0, 0, 0);
        const ontem = new Date(hoje);
        ontem.setDate(ontem.getDate() - 1);

        const diaMensagem = new Date(dataMensagem);
        diaMensagem.setHours(0, 0, 0, 0);

        if (diaMensagem.getTime() === hoje.getTime()) return "Hoje";
        if (diaMensagem.getTime() === ontem.getTime()) return "Ontem";

        const opcoes = { day: "numeric", month: "long" };
        if (dataMensagem.getFullYear() !== hoje.getFullYear()) opcoes.year = "numeric";
        return dataMensagem.toLocaleDateString("pt-BR", opcoes);
    }

    let conversaEstavaNoFimAoFocar = false;
    let ajustePosicaoTecladoRealizado = false;
    let aguardandoEstabilizacaoTeclado = false;
    let frameAjusteTeclado = null;
    let campoMensagemEmFoco = false;
    let tecladoFoiDetectado = false;
    let alturaViewportAntesDoTeclado = null;
    let alturaLayoutAntesDoTeclado = null;
    const paddingInferiorOriginalMensagens = 110;

    function prepararAberturaTeclado() {
        if (tecladoFoiDetectado) return;

        const viewport = window.visualViewport;
        alturaViewportAntesDoTeclado = viewport ? viewport.height : window.innerHeight;
        alturaLayoutAntesDoTeclado = window.innerHeight;

        const distanciaAteOFim = lista.scrollHeight - lista.scrollTop - lista.clientHeight;
        conversaEstavaNoFimAoFocar = !lista.hidden && distanciaAteOFim <= 80;
        ajustePosicaoTecladoRealizado = false;
    }

    // Captura o viewport antes de o Android redimensioná-lo para abrir o teclado.
    campo.addEventListener("pointerdown", function() {
        encerrarModoSelecao();
        prepararAberturaTeclado();
    }, { passive: true });
    campo.addEventListener("touchstart", prepararAberturaTeclado, { passive: true });
    
    // Mantém a área das mensagens exatamente 5px acima da barra de digitação.
    function atualizarLimiteMensagens() {
        if (formulario.hidden || lista.hidden) return;
        const limiteMensagens = lista.getBoundingClientRect().bottom;
        const topoFormulario = formulario.getBoundingClientRect().top;
        const corte = Math.max(0, limiteMensagens - (topoFormulario - 5));
        lista.style.setProperty("--teclado-corte", corte + "px");
        lista.classList.add("teclado-aberto");
    }

    // Ajusta a altura do campo conforme o texto, até o limite visual de 130px.
    // Se a última mensagem estava visível, acompanha toda a subida da borda inferior da área.
    function ajustarAlturaCampoMensagem() {
        const mensagens = lista.querySelectorAll(".conversa-mensagem");
        const ultimaMensagem = mensagens[mensagens.length - 1];
        const formularioVisivel = !formulario.hidden && !lista.hidden && Boolean(ultimaMensagem);
        const topoFormularioAntes = formularioVisivel
            ? formulario.getBoundingClientRect().top
            : null;
        let ultimaMensagemEstavaVisivel = false;

        if (formularioVisivel) {
            const limiteLista = lista.getBoundingClientRect();
            const limiteVisivel = Math.min(limiteLista.bottom, topoFormularioAntes - 5);
            const mensagemAntes = ultimaMensagem.getBoundingClientRect();
            ultimaMensagemEstavaVisivel = mensagemAntes.bottom > limiteLista.top &&
                mensagemAntes.top < limiteVisivel;
        }

        campo.style.height = "auto";
        const alturaMaxima = 130;
        const altura = Math.min(campo.scrollHeight, alturaMaxima);
        campo.style.height = altura + "px";
        campo.style.overflowY = campo.scrollHeight > alturaMaxima ? "auto" : "hidden";
        atualizarLimiteMensagens();

        if (!ultimaMensagemEstavaVisivel) return;

        requestAnimationFrame(function() {
            const topoFormularioDepois = formulario.getBoundingClientRect().top;
            if (topoFormularioAntes === null || topoFormularioDepois >= topoFormularioAntes) return;

            // Cria espaço rolável antes de deslocar: a lista normalmente já está
            // no scroll máximo, então apenas alterar scrollTop seria ignorado pelo navegador.
            const deslocamento = topoFormularioAntes - topoFormularioDepois;
            const paddingAtual = parseFloat(window.getComputedStyle(lista).paddingBottom) ||
                paddingInferiorOriginalMensagens;
            const paddingNovo = Math.max(
                paddingInferiorOriginalMensagens,
                paddingAtual + deslocamento
            );
            lista.style.paddingBottom = paddingNovo + "px";

            requestAnimationFrame(function() {
                lista.scrollTop += deslocamento;
                atualizarLimiteMensagens();
            });
        });
    }

    campo.addEventListener("input", ajustarAlturaCampoMensagem);
    ajustarAlturaCampoMensagem();


    campo.addEventListener("focus", function() {
        if (alturaViewportAntesDoTeclado === null) prepararAberturaTeclado();
        campoMensagemEmFoco = true;
        aguardandoEstabilizacaoTeclado = false;
        if (frameAjusteTeclado !== null) {
            window.cancelAnimationFrame(frameAjusteTeclado);
            frameAjusteTeclado = null;
        }
        ajustarBarraAoTeclado();
    });

    campo.addEventListener("blur", function() {
        campoMensagemEmFoco = false;
        tecladoFoiDetectado = false;
        alturaViewportAntesDoTeclado = null;
        alturaLayoutAntesDoTeclado = null;
        aguardandoEstabilizacaoTeclado = false;
        if (frameAjusteTeclado !== null) {
            window.cancelAnimationFrame(frameAjusteTeclado);
            frameAjusteTeclado = null;
        }
        document.documentElement.style.setProperty("--teclado-inset", "0px");
        lista.style.paddingBottom = "";
        ajustePosicaoTecladoRealizado = false;
        conversaEstavaNoFimAoFocar = false;
    });

    function ajustarPosicaoConversaComTeclado() {
        if (aguardandoEstabilizacaoTeclado || ajustePosicaoTecladoRealizado ||
            !conversaEstavaNoFimAoFocar) return;

        aguardandoEstabilizacaoTeclado = true;
        let alturaAnterior = null;
        let topoAnterior = null;
        let quadrosEstaveis = 0;
        let quadrosObservados = 0;

        function observarEstabilizacao() {
            if (!aguardandoEstabilizacaoTeclado || !tecladoFoiDetectado) return;

            const alturaAtual = window.visualViewport
                ? window.visualViewport.height
                : window.innerHeight;
            const topoAtual = formulario.getBoundingClientRect().top;

            if (alturaAnterior !== null &&
                Math.abs(alturaAtual - alturaAnterior) <= 0.5 &&
                Math.abs(topoAtual - topoAnterior) <= 0.5) {
                quadrosEstaveis++;
            } else {
                quadrosEstaveis = 0;
            }

            alturaAnterior = alturaAtual;
            topoAnterior = topoAtual;
            quadrosObservados++;

            if (quadrosEstaveis >= 3 || quadrosObservados >= 60) {
                aguardandoEstabilizacaoTeclado = false;
                frameAjusteTeclado = null;

                if (!formulario.hidden && !lista.hidden && conversaEstavaNoFimAoFocar) {
                    const ultimaMensagem = lista.lastElementChild;
                    if (ultimaMensagem) {
                        const fimUltimaMensagem = ultimaMensagem.getBoundingClientRect().bottom;
                        const topoFormulario = formulario.getBoundingClientRect().top;
                        const deslocamentoNecessario = Math.max(
                            0,
                            fimUltimaMensagem - (topoFormulario - 6)
                        );
                        const distanciaAteOFim = Math.max(
                            0,
                            lista.scrollHeight - lista.scrollTop - lista.clientHeight
                        );
                        const espacoAdicional = Math.max(
                            0,
                            deslocamentoNecessario - distanciaAteOFim
                        );

                        // Aumenta temporariamente a área rolável para permitir a subida real da última mensagem.
                        lista.style.paddingBottom =
                            (paddingInferiorOriginalMensagens + espacoAdicional) + "px";

                        requestAnimationFrame(function() {
                            const reduzirMovimento = window.matchMedia &&
                                window.matchMedia("(prefers-reduced-motion: reduce)").matches;

                            lista.scrollTo({
                                top: lista.scrollHeight,
                                behavior: reduzirMovimento ? "auto" : "smooth"
                            });
                            ajustePosicaoTecladoRealizado = true;
                        });
                    }
                }

                return;
            }

            frameAjusteTeclado = window.requestAnimationFrame(observarEstabilizacao);
        }

        frameAjusteTeclado = window.requestAnimationFrame(observarEstabilizacao);
    }

    function ajustarBarraAoTeclado() {
        const viewport = window.visualViewport;
        const alturaViewportAtual = viewport ? viewport.height : window.innerHeight;
        const reducaoViewport = campoMensagemEmFoco && alturaViewportAntesDoTeclado !== null
            ? alturaViewportAntesDoTeclado - alturaViewportAtual
            : 0;
        const reducaoLayout = campoMensagemEmFoco && alturaLayoutAntesDoTeclado !== null
            ? alturaLayoutAntesDoTeclado - window.innerHeight
            : 0;
        const tecladoAberto = campoMensagemEmFoco &&
            Math.max(reducaoViewport, reducaoLayout) > 100 &&
            !formulario.hidden && !lista.hidden;

        const alturaLayout = window.innerHeight;
        const alturaVisivel = viewport ? viewport.height + viewport.offsetTop : alturaLayout;
        const alturaTeclado = Math.max(0, alturaLayout - alturaVisivel);
        document.documentElement.style.setProperty("--teclado-inset", alturaTeclado + "px");

        window.requestAnimationFrame(function() {
            if (tecladoAberto) {
                tecladoFoiDetectado = true;
                ajustarPosicaoConversaComTeclado();

                atualizarLimiteMensagens();
                return;
            }

            if (!tecladoFoiDetectado) return;

            tecladoFoiDetectado = false;
            aguardandoEstabilizacaoTeclado = false;
            if (frameAjusteTeclado !== null) {
                window.cancelAnimationFrame(frameAjusteTeclado);
                frameAjusteTeclado = null;
            }
            atualizarLimiteMensagens();
            lista.style.paddingBottom = "";
            ajustePosicaoTecladoRealizado = false;
        });
    }

    if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", ajustarBarraAoTeclado);
        window.visualViewport.addEventListener("scroll", ajustarBarraAoTeclado);
    }
    window.addEventListener("resize", ajustarBarraAoTeclado);

    function rolarParaFim() {
        lista.scrollTop = lista.scrollHeight;
    }

    const mensagensPorId = new Map();
    let ultimoVistoEm = null;
    let intervaloRecibo = null;

    function formatarTempoVisto(data) {
        const minutos = Math.max(0, Math.floor((Date.now() - new Date(data).getTime()) / 60000));

        if (minutos < 30) return "Visto";

        if (minutos < 60) {
            return "Visto há " + minutos + " min";
        }

        const horas = Math.floor(minutos / 60);

        if (horas < 6) {
            const minutosRestantes = minutos % 60;
            return minutosRestantes === 0
                ? "Visto há " + horas + "h"
                : "Visto há " + horas + "h " + minutosRestantes + "min";
        }

        if (horas < 24) {
            return "Visto há " + horas + "h";
        }

        const dias = Math.floor(minutos / 1440);

        if (dias < 7) {
            return "Visto há " + dias + (dias === 1 ? " dia" : " dias");
        }

        if (dias < 30) {
            const semanas = Math.floor(dias / 7);
            return "Visto há " + semanas + (semanas === 1 ? " semana" : " semanas");
        }

        const meses = Math.floor(dias / 30);
        return "Visto há " + meses + (meses === 1 ? " mês" : " meses");
    }

    function atualizarIndicadorVisto() {
        lista.querySelectorAll(".conversa-recibo").forEach(elemento => elemento.remove());
        if (!ultimoVistoEm || !usuarioAtual) return;

        const instanteLeitura = new Date(ultimoVistoEm).getTime();
        const ultimaMensagemVista = Array.from(mensagensPorId.values())
            .filter(mensagem =>
                mensagem.sender_id === usuarioAtual.id &&
                new Date(mensagem.created_at).getTime() <= instanteLeitura
            )
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];

        if (!ultimaMensagemVista) return;
        const item = lista.querySelector('[data-message-id="' + ultimaMensagemVista.id + '"]');
        if (!item) return;

        const recibo = document.createElement("small");
        recibo.className = "conversa-recibo";
        recibo.textContent = formatarTempoVisto(ultimoVistoEm);
        recibo.title = "Visto em " + new Date(ultimoVistoEm).toLocaleString("pt-BR");
        item.appendChild(recibo);
    }

    function atualizarEstadoVazio() {
        const existeMensagem = Boolean(lista.querySelector(".conversa-mensagem"));
        const aviso = lista.querySelector(".conversa-estado");
        if (existeMensagem && aviso) aviso.remove();
        if (!existeMensagem && !aviso) {
            const vazio = document.createElement("p");
            vazio.className = "conversa-estado";
            vazio.textContent = "Esta conversa ainda não tem mensagens. Envie a primeira!";
            lista.appendChild(vazio);
        }
    }

    function removerMensagemDaTela(id) {
        mensagensOcultasPendentes.add(id);
        const item = lista.querySelector('[data-message-id="' + id + '"]');
        const chaveData = item ? item.dataset.dateKey : null;
        if (item) item.remove();
        if (chaveData && !lista.querySelector('.conversa-mensagem[data-date-key="' + chaveData + '"]')) {
            const marcadorData = lista.querySelector('.conversa-separador-data[data-date-key="' + chaveData + '"]');
            if (marcadorData) marcadorData.remove();
        }
        mensagensRenderizadas.delete(id);
        mensagensPorId.delete(id);
        reacoesPorMensagem.delete(id);
        if (mensagemAlvoReacao === id) fecharPainelReacoes();
        if (typeof mensagensSelecionadas !== "undefined") {
            mensagensSelecionadas.delete(id);
            atualizarBarraSelecao();
        }
        atualizarEstadoVazio();
        atualizarIndicadorVisto();
    }

    async function renderizarAcoesConviteDesafio(challengeId, container) {
        container.replaceChildren();

        const { data, error } = await supabaseClient.rpc("get_friend_challenge_invitations");
        if (error) {
            container.textContent = "Não foi possível verificar este convite.";
            console.error("Erro ao consultar convite de desafio:", error);
            return;
        }

        const convite = (data || []).find(item => item.id === challengeId);
        if (!convite) {
            container.textContent = "Este convite expirou ou não está mais disponível.";
            return;
        }

        function adicionarBotao(rotulo, acao, classe, botoes) {
            const botao = document.createElement("button");
            botao.type = "button";
            botao.className = "conversa-desafio-botao " + (classe || "");
            botao.textContent = rotulo;
            botao.addEventListener("click", () => responderConviteDesafio(challengeId, acao, container));
            botoes.appendChild(botao);
        }

        function adicionarBotaoAbrir() {
            const botao = document.createElement("button");
            botao.type = "button";
            botao.className = "conversa-desafio-botao";
            botao.textContent = "Abrir partida";
            botao.addEventListener("click", () => {
                window.location.href = "desafios.html?desafio=" + encodeURIComponent(challengeId);
            });
            container.appendChild(botao);
        }

        if (convite.status === "in_progress") {
            const aviso = document.createElement("strong");
            aviso.className = "conversa-status-desafio";
            aviso.textContent = convite.opponent_id === usuarioAtual.id
                ? "Você aceitou o convite. A partida começou."
                : "Seu amigo aceitou o convite. A partida começou.";
            container.appendChild(aviso);
            adicionarBotaoAbrir();
            return;
        }

        if (convite.status !== "pending") {
            container.textContent = "Este convite não está mais disponível.";
            return;
        }

        if (convite.opponent_id !== usuarioAtual.id) {
            container.textContent = "Convite enviado. Aguardando resposta do amigo.";
            return;
        }

        const botoes = document.createElement("div");
        botoes.className = "conversa-desafio-botoes";
        adicionarBotao("Aceitar desafio", true, "aceitar", botoes);
        adicionarBotao("Recusar", false, "recusar", botoes);
        container.appendChild(botoes);
    }

    async function responderConviteDesafio(challengeId, aceitar, container) {
        container.querySelectorAll("button").forEach(botao => botao.disabled = true);
        try {
            const { data, error } = await supabaseClient.rpc("respond_friend_challenge", {
                p_challenge_id: challengeId,
                p_accept: aceitar
            });
            if (error) throw error;

            container.replaceChildren();
            if (data === "expired") {
                container.textContent = "Este convite expirou e não pode mais ser aceito.";
            } else if (data === "accepted" && aceitar) {
                const { data: messageId, error: messageError } = await supabaseClient.rpc("send_chat_message", {
                    p_contact_id: contatoId,
                    p_body: "Aceitei seu convite para o desafio de matemática. A partida já começou!"
                });
                if (!messageError && window.maPushNotifications && messageId) {
                    await window.maPushNotifications.enviarEvento("message", { message_id: messageId });
                }
                const aviso = document.createElement("strong");
                aviso.className = "conversa-status-desafio";
                aviso.textContent = "Desafio aceito. A partida começou.";
                container.appendChild(aviso);
                const abrir = document.createElement("button");
                abrir.type = "button";
                abrir.className = "conversa-desafio-botao";
                abrir.textContent = "Abrir partida";
                abrir.addEventListener("click", () => {
                    window.location.href = "desafios.html?desafio=" + encodeURIComponent(challengeId);
                });
                container.appendChild(abrir);
            } else if (data === "declined" && !aceitar) {
                container.textContent = "Você recusou o convite.";
            } else {
                container.textContent = "Não foi possível concluir a resposta ao convite.";
            }
        } catch (erro) {
            console.error("Erro ao responder convite de desafio:", erro);
            container.textContent = erro.message || "Não foi possível responder ao convite.";
        }
    }

    async function renderizarAcoesSolicitacaoProfessor(requestId, messageId, container) {
        container.replaceChildren();

        const { data: estadoAtual, error } = await supabaseClient.rpc(
            "get_teacher_request_status",
            { p_request_id: requestId, p_message_id: messageId }
        );

        if (error) {
            container.textContent = "Não foi possível verificar o estado desta solicitação.";
            console.error("Erro ao consultar estado da solicitação:", error);
            return;
        }

        const rotulos = {
            pendente: "Aguardando análise",
            em_analise: "Em análise",
            aprovada: "Solicitação aprovada",
            rejeitada: "Solicitação reprovada"
        };

        if (estadoAtual === "aprovada" || estadoAtual === "rejeitada") {
            const finalizada = document.createElement("strong");
            finalizada.className = "conversa-status-solicitacao finalizada " + estadoAtual;
            finalizada.textContent = rotulos[estadoAtual];
            container.appendChild(finalizada);
            return;
        }

        if (estadoAtual === "em_analise") {
            const emAnalise = document.createElement("strong");
            emAnalise.className = "conversa-status-solicitacao em-analise";
            emAnalise.textContent = rotulos.em_analise;
            container.appendChild(emAnalise);
        }

        const botoes = document.createElement("div");
        botoes.className = "conversa-botoes-decisao";

        function adicionarBotao(rotulo, decisao, classe) {
            const botao = document.createElement("button");
            botao.type = "button";
            botao.className = "conversa-decisao-botao " + classe;
            botao.textContent = rotulo;
            botao.addEventListener("click", function() {
                executarDecisaoSolicitacaoProfessor(requestId, messageId, decisao, container);
            });
            botoes.appendChild(botao);
        }

        adicionarBotao("Aprovar", "aprovar", "aprovar");
        adicionarBotao("Reprovar", "reprovar", "reprovar");

        if (estadoAtual === "pendente") {
            adicionarBotao("Em análise", "analise", "analise");
        }

        container.appendChild(botoes);
    }

    async function executarDecisaoSolicitacaoProfessor(requestId, messageId, decisao, container) {
        if (decisao === "aprovar" && !window.confirm("Aprovar esta solicitação e alterar a conta para professor?")) return;
        if (decisao === "reprovar" && !window.confirm("Reprovar esta solicitação? A conta continuará como aluno.")) return;

        container.querySelectorAll("button").forEach(botao => botao.disabled = true);

        try {
            const { data, error } = await supabaseClient.rpc("decide_teacher_request", {
                p_request_id: requestId,
                p_decision: decisao,
                p_message_id: messageId
            });

            if (error) throw error;

            if (window.maPushNotifications) {
                await window.maPushNotifications.enviarEvento("teacher_decision", { request_id: requestId });
            }

            renderizarAcoesSolicitacaoProfessor(requestId, messageId, container);

            if (data === "em_analise") {
                window.alert("Solicitação marcada como em análise. O usuário recebeu uma mensagem automática.");
            } else if (data === "aprovada") {
                window.alert("Solicitação aprovada. A conta agora é de professor.");
            } else if (data === "rejeitada") {
                window.alert("Solicitação reprovada. A conta continua como aluno.");
            }

        } catch (erro) {
            console.error("Erro ao decidir solicitação de professor:", erro);
            window.alert(erro.message || "Não foi possível registrar a decisão.");
            renderizarAcoesSolicitacaoProfessor(requestId, messageId, container);
        }
    }


    const painelReacoesMensagem = document.getElementById("painelReacoesMensagem");
    const seletorEmojis = document.getElementById("seletorEmojis");
    const fecharSeletorEmojis = document.getElementById("fecharSeletorEmojis");
    const pesquisaEmojis = document.getElementById("pesquisaEmojis");
    const categoriasEmojis = document.getElementById("categoriasEmojis");
    const gradeEmojis = document.getElementById("gradeEmojis");

    const EMOJIS_RAPIDOS = ["❤️", "😂", "😮", "😢", "🙏"];
    const CATALOGO_EMOJIS = {
        "Smileys": [
            "😀|rosto feliz sorriso", "😃|sorriso alegre", "😄|sorriso olhos felizes", "😁|sorriso dentes", "😆|rindo feliz", "😅|suor sorriso", "🤣|rolando rir", "😂|chorando rir", "🙂|sorriso", "🙃|rosto invertido", "😉|piscadela", "😊|feliz sorriso", "😇|anjo", "🥰|amor apaixonado", "😍|olhos coração", "🤩|estrela", "😘|beijo", "😋|delicioso", "😛|língua", "😜|piscando língua", "🤪|maluco", "😎|óculos sol", "🤓|nerd", "🧐|investigando", "🤔|pensando", "🫡|continência", "🤗|abraço", "🤭|mão boca", "🫢|surpreso mão boca", "🤫|silêncio", "🤥|mentira", "😶|sem palavras", "😐|neutro", "😑|sem expressão", "😏|sorriso malicioso", "😒|descontente", "🙄|revirando olhos", "😬|careta", "🤐|boca fechada", "🫠|derretendo", "😴|sono", "🤤|babando", "😷|máscara", "🤒|doente", "🤕|machucado", "🤢|enjoado", "🤮|vomitando", "🥵|calor", "🥶|frio", "🥳|festa", "🥺|fofo implorando", "😢|chorando", "😭|chorando muito", "😤|irritado", "😡|bravo", "🤬|raiva", "😱|grito medo", "😨|medo", "😰|ansioso", "😥|triste aliviado", "😓|suor", "🤯|explodindo cabeça", "😳|envergonhado", "🥹|emocionado", "😮|surpreso", "😯|espantado", "😲|chocado", "😵|tonto", "🤨|sobrancelha", "😕|confuso", "🫤|rosto confuso", "🙁|triste", "☹️|carrancudo", "😟|preocupado", "😞|decepcionado", "😔|pensativo triste", "😣|sofrendo", "😖|frustrado", "😫|cansado", "😩|exausto", "🥱|bocejando"
        ],
        "Pessoas": [
            "👋|aceno oi tchau", "🤚|mão levantada", "🖐️|mão aberta", "✋|pare mão", "🖖|saudação vulcana", "👌|ok", "🤌|dedos juntos", "🤏|pequeno", "✌️|paz vitória", "🤞|dedos cruzados sorte", "🫰|coração dedos", "🤟|amor gesto", "🤘|rock", "🤙|me liga", "👈|apontando esquerda", "👉|apontando direita", "👆|apontando cima", "👇|apontando baixo", "☝️|um", "👍|joinha gostei", "👎|não gostei", "✊|punho", "👊|soco", "🤛|punho esquerda", "🤜|punho direita", "👏|palmas aplausos", "🙌|mãos para cima", "👐|mãos abertas", "🤲|mãos juntas", "🙏|oração obrigado", "💪|força", "🫶|mãos coração", "💅|unha", "🤝|aperto mãos", "💃|dança", "🕺|dançando", "🧑‍🎓|estudante", "👨‍🏫|professor", "👩‍🏫|professora"
        ],
        "Animais": [
            "🐶|cachorro", "🐱|gato", "🐭|rato", "🐹|hamster", "🐰|coelho", "🦊|raposa", "🐻|urso", "🐼|panda", "🐨|coala", "🐯|tigre", "🦁|leão", "🐮|vaca", "🐷|porco", "🐸|sapo", "🐵|macaco", "🙈|macaco olhos", "🙉|macaco ouvidos", "🙊|macaco boca", "🐔|galinha", "🐧|pinguim", "🐦|pássaro", "🦆|pato", "🦅|águia", "🦉|coruja", "🦇|morcego", "🐺|lobo", "🐗|javali", "🐴|cavalo", "🦄|unicórnio", "🐝|abelha", "🦋|borboleta", "🐌|caracol", "🐞|joaninha", "🐢|tartaruga", "🐍|cobra", "🦎|lagarto", "🐙|polvo", "🦀|caranguejo", "🐠|peixe", "🐬|golfinho", "🐳|baleia", "🦈|tubarão", "🐊|jacaré", "🌵|cacto", "🌲|árvore", "🌻|girassol", "🌹|rosa", "🌈|arco íris"
        ],
        "Comida": [
            "🍎|maçã", "🍐|pera", "🍊|laranja", "🍋|limão", "🍌|banana", "🍉|melancia", "🍇|uva", "🍓|morango", "🫐|mirtilo", "🍒|cereja", "🍍|abacaxi", "🥭|manga", "🥑|abacate", "🍆|berinjela", "🥕|cenoura", "🌽|milho", "🌶️|pimenta", "🥒|pepino", "🥦|brócolis", "🧄|alho", "🍞|pão", "🥐|croissant", "🥨|pretzel", "🧀|queijo", "🥚|ovo", "🍳|cozinhando", "🥞|panqueca", "🧇|waffle", "🥓|bacon", "🍔|hambúrguer", "🍟|batata frita", "🍕|pizza", "🌭|cachorro quente", "🥪|sanduíche", "🌮|taco", "🌯|burrito", "🍜|macarrão", "🍝|espaguete", "🍣|sushi", "🍩|rosquinha", "🍪|biscoito", "🎂|bolo aniversário", "🍰|fatia bolo", "🧁|cupcake", "🍫|chocolate", "🍿|pipoca", "☕|café", "🧋|chá bolhas", "🥤|copo", "🧃|suco"
        ],
        "Atividades": [
            "⚽|futebol", "🏀|basquete", "🏈|futebol americano", "⚾|beisebol", "🎾|tênis", "🏐|vôlei", "🏓|ping pong", "🏸|badminton", "🥇|medalha ouro", "🥈|medalha prata", "🥉|medalha bronze", "🏆|troféu", "🎯|alvo", "🎮|videogame", "🎲|dado", "🧩|quebra cabeça", "🎨|arte", "🎤|microfone", "🎧|fone", "🎹|piano", "🎸|guitarra", "🎬|cinema", "🎭|teatro", "🎉|festa", "🎊|confete", "🎈|balão", "🎁|presente", "🎀|laço", "🪄|varinha mágica", "📚|livros estudo", "✏️|lápis", "🧠|cérebro", "🧮|ábaco matemática", "📐|esquadro geometria", "📏|régua", "💡|ideia"
        ],
        "Viagem": [
            "🚗|carro", "🚕|táxi", "🚌|ônibus", "🚎|trólebus", "🏎️|carro corrida", "🚓|polícia", "🚑|ambulância", "🚒|bombeiro", "🚲|bicicleta", "🛵|moto", "✈️|avião", "🚀|foguete", "🛸|disco voador", "🚁|helicóptero", "🚂|trem", "🚆|trem", "🚢|navio", "⛵|barco", "🏠|casa", "🏡|casa jardim", "🏫|escola", "🏰|castelo", "🗼|torre", "🌋|vulcão", "🏖️|praia", "🏝️|ilha", "🏕️|acampamento", "⛰️|montanha", "🌃|cidade noite", "🌇|pôr do sol", "🌅|nascer sol", "🌌|galáxia", "🌍|terra", "🌙|lua", "⭐|estrela", "🌟|estrela brilhante", "☀️|sol", "⛅|nuvem sol", "❄️|neve", "⚡|raio"
        ],
        "Objetos": [
            "⌚|relógio", "📱|celular", "💻|computador", "⌨️|teclado", "🖥️|monitor", "🖨️|impressora", "🖱️|mouse", "💽|disco", "💾|disquete", "📷|câmera", "📹|filmadora", "🔋|bateria", "🔌|tomada", "💡|lâmpada", "🔦|lanterna", "📔|caderno", "📕|livro", "📖|livro aberto", "📃|página", "📎|clipe", "📌|alfinete", "✂️|tesoura", "🔒|cadeado", "🔑|chave", "🔨|martelo", "🛠️|ferramentas", "🎒|mochila", "👑|coroa", "💎|diamante", "🪙|moeda", "💰|dinheiro", "🛍️|sacola", "🧸|ursinho", "🪁|pipa", "🧹|vassoura", "🧪|tubo ensaio", "🔭|telescópio", "🔬|microscópio"
        ],
        "Símbolos": [
            "❤️|coração amor", "🧡|coração laranja", "💛|coração amarelo", "💚|coração verde", "💙|coração azul", "💜|coração roxo", "🖤|coração preto", "🤍|coração branco", "🤎|coração marrom", "💔|coração partido", "❣️|coração exclamação", "💕|dois corações", "💞|corações girando", "💓|coração batendo", "💗|coração crescendo", "💖|coração brilhante", "💘|coração flecha", "💝|coração presente", "💯|cem perfeito", "💢|raiva", "💥|explosão", "💫|estrela", "💦|gotas", "💨|vento", "🕳️|buraco", "💬|balão conversa", "💭|pensamento", "🗯️|balão raiva", "🔥|fogo", "✨|brilho", "🎵|nota musical", "🎶|música", "🔔|sino", "🔕|sino mudo", "✅|certo", "❌|errado", "❓|interrogação", "❗|exclamação", "⭕|círculo", "➕|mais", "➖|menos", "♾️|infinito", "🔴|círculo vermelho", "🟠|círculo laranja", "🟡|círculo amarelo", "🟢|círculo verde", "🔵|círculo azul", "🟣|círculo roxo", "⚫|círculo preto", "⚪|círculo branco"
        ]
    };

    function normalizarBuscaEmoji(valor) {
        return String(valor || "").toLocaleLowerCase("pt-BR")
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }

    function prepararIndiceEmojis() {
        if (indiceEmojis) return;
        indiceEmojis = Object.entries(CATALOGO_EMOJIS).flatMap(([categoria, lista]) =>
            lista.map(item => {
                const partes = item.split("|");
                const emoji = partes[0];
                const palavras = partes[1] || "";
                return { categoria, emoji, palavras, busca: normalizarBuscaEmoji(emoji + " " + palavras) };
            })
        );
    }

    function obterEmojisDaCategoria(categoria) {
        if (categoria === "Recentes") return emojisRecentes.map(emoji => ({ emoji, palavras: "recente usado recentemente" }));
        prepararIndiceEmojis();
        return indiceEmojis.filter(item => item.categoria === categoria);
    }

    function carregarEmojisRecentes() {
        try {
            const salvos = JSON.parse(localStorage.getItem("ma_emojis_recentes_" + usuarioAtual.id) || "[]");
            emojisRecentes = Array.isArray(salvos) ? salvos.filter(item => typeof item === "string").slice(0, 24) : [];
        } catch (_) {
            emojisRecentes = [];
        }
    }

    function salvarEmojiRecente(emoji) {
        emojisRecentes = [emoji, ...emojisRecentes.filter(item => item !== emoji)].slice(0, 24);
        try {
            localStorage.setItem("ma_emojis_recentes_" + usuarioAtual.id, JSON.stringify(emojisRecentes));
        } catch (_) {}
    }

    function renderizarCategoriasEmojis() {
        if (!categoriasEmojis) return;
        if (!categoriasEmojisPreparadas) {
            const fragmento = document.createDocumentFragment();
            ["Recentes", ...Object.keys(CATALOGO_EMOJIS)].forEach(categoria => {
                const botao = document.createElement("button");
                botao.type = "button";
                botao.dataset.categoriaEmoji = categoria;
                botao.textContent = categoria;
                fragmento.appendChild(botao);
            });
            categoriasEmojis.replaceChildren(fragmento);
            categoriasEmojisPreparadas = true;
        }
        categoriasEmojis.querySelectorAll("button").forEach(botao => {
            const ativa = botao.dataset.categoriaEmoji === categoriaEmojiAtiva;
            botao.classList.toggle("ativa", ativa);
            botao.setAttribute("aria-pressed", String(ativa));
        });
    }

    function renderizarGradeEmojis() {
        if (!gradeEmojis) return;
        prepararIndiceEmojis();
        const termo = normalizarBuscaEmoji((pesquisaEmojis?.value || "").trim());
        const itens = termo ? indiceEmojis.filter(item => item.busca.includes(termo)) : obterEmojisDaCategoria(categoriaEmojiAtiva);
        const fragmento = document.createDocumentFragment();
        if (!itens.length) {
            const vazio = document.createElement("p");
            vazio.className = "conversa-emojis-vazio";
            vazio.textContent = termo ? "Nenhum emoji encontrado." : "Seus emojis recentes aparecerão aqui.";
            fragmento.appendChild(vazio);
        } else {
            itens.forEach(item => {
                const botao = document.createElement("button");
                botao.type = "button";
                botao.className = "conversa-emoji-opcao";
                botao.textContent = item.emoji;
                botao.title = item.palavras;
                botao.dataset.emoji = item.emoji;
                botao.setAttribute("aria-label", item.emoji + " " + item.palavras);
                fragmento.appendChild(botao);
            });
        }
        gradeEmojis.replaceChildren(fragmento);
    }

    function abrirSeletorEmojis(messageId) {
        if (!messageId || somenteLeitura || !seletorEmojis) return;
        fecharPainelReacoes();
        mensagemAlvoReacao = messageId;
        categoriaEmojiAtiva = emojisRecentes.length ? "Recentes" : "Smileys";
        if (pesquisaEmojis) pesquisaEmojis.value = "";
        seletorEmojis.hidden = false;
        document.body.classList.add("seletor-emojis-aberto");
        requestAnimationFrame(() => {
            renderizarCategoriasEmojis();
            renderizarGradeEmojis();
        });
    }

    function fecharSeletorEmoji() {
        if (seletorEmojis) seletorEmojis.hidden = true;
        document.body.classList.remove("seletor-emojis-aberto");
        mensagemAlvoReacao = null;
    }

    function fecharPainelReacoes() {
        if (painelReacoesMensagem) painelReacoesMensagem.hidden = true;
        mensagemAlvoReacao = null;
    }

    function posicionarPainelReacoes() {
        if (!painelReacoesMensagem || painelReacoesMensagem.hidden || !mensagemAlvoReacao) return;
        const item = lista.querySelector('.conversa-mensagem[data-message-id="' + mensagemAlvoReacao + '"]');
        if (!item) {
            fecharPainelReacoes();
            return;
        }
        const rect = item.getBoundingClientRect();
        const area = lista.getBoundingClientRect();
        const limiteInferior = Math.min(window.innerHeight, area.bottom, formulario.getBoundingClientRect().top - 5);
        const limiteSuperior = Math.max(0, area.top);
        const meioArea = (limiteSuperior + limiteInferior) / 2;
        const altura = painelReacoesMensagem.offsetHeight || 52;
        const largura = painelReacoesMensagem.offsetWidth || Math.min(330, window.innerWidth - 20);
        const abaixo = (rect.top + rect.bottom) / 2 < meioArea;
        let topo = abaixo ? rect.bottom + 9 : rect.top - altura - 9;
        topo = Math.max(8, Math.min(topo, window.innerHeight - altura - 8));
        let esquerda = (rect.left + rect.right) / 2 - largura / 2;
        esquerda = Math.max(8, Math.min(esquerda, window.innerWidth - largura - 8));
        painelReacoesMensagem.style.top = topo + "px";
        painelReacoesMensagem.style.left = esquerda + "px";
    }

    function prepararPainelReacoes() {
        if (!painelReacoesMensagem || painelReacoesMensagem.dataset.preparado === "true") return;
        const fragmento = document.createDocumentFragment();
        EMOJIS_RAPIDOS.forEach(emoji => {
            const botao = document.createElement("button");
            botao.type = "button";
            botao.className = "conversa-reacao-rapida";
            botao.dataset.emoji = emoji;
            botao.textContent = emoji;
            botao.setAttribute("aria-label", "Reagir com " + emoji);
            fragmento.appendChild(botao);
        });
        const mais = document.createElement("button");
        mais.type = "button";
        mais.className = "conversa-reacao-mais";
        mais.textContent = "+";
        mais.setAttribute("aria-label", "Escolher outro emoji");
        fragmento.appendChild(mais);
        painelReacoesMensagem.replaceChildren(fragmento);
        painelReacoesMensagem.dataset.preparado = "true";
    }

    function abrirPainelReacoes(item) {
        if (!item || somenteLeitura || !painelReacoesMensagem) return;
        mensagemAlvoReacao = item.dataset.messageId;
        prepararPainelReacoes();
        const minhaReacao = reacoesPorMensagem.get(mensagemAlvoReacao)?.get(usuarioAtual.id)?.emoji || null;
        painelReacoesMensagem.querySelectorAll(".conversa-reacao-rapida").forEach(botao => {
            const selecionada = botao.dataset.emoji === minhaReacao;
            botao.classList.toggle("selecionada", selecionada);
            botao.setAttribute("aria-pressed", String(selecionada));
        });
        painelReacoesMensagem.hidden = false;
        posicionarPainelReacoes();
    }

    function atualizarResumoReacoes(messageId, emojiAnimado = null, animarSaida = false) {
        const item = lista.querySelector('.conversa-mensagem[data-message-id="' + messageId + '"]');
        if (!item) return;
        const area = item.querySelector(".conversa-reacoes");
        if (!area) return;
        const reacoes = reacoesPorMensagem.get(messageId);
        if (!reacoes || !reacoes.size) {
            if (animarSaida && !area.hidden) {
                area.classList.remove("conversa-reacoes-saindo");
                void area.offsetWidth;
                area.classList.add("conversa-reacoes-saindo");
                window.setTimeout(() => {
                    if (!reacoesPorMensagem.get(messageId)?.size) {
                        area.hidden = true;
                        area.replaceChildren();
                    }
                    area.classList.remove("conversa-reacoes-saindo");
                }, 180);
            } else {
                area.hidden = true;
                area.replaceChildren();
            }
            return;
        }
        area.classList.remove("conversa-reacoes-saindo");
        area.replaceChildren();

        const grupos = new Map();
        reacoes.forEach((registro, userId) => {
            if (!grupos.has(registro.emoji)) grupos.set(registro.emoji, { total: 0, minha: false });
            const grupo = grupos.get(registro.emoji);
            grupo.total += 1;
            if (userId === usuarioAtual.id) grupo.minha = true;
        });

        const entradas = Array.from(grupos.entries()).sort((a, b) => b[1].total - a[1].total);
        const totalReacoes = Array.from(reacoes.values()).length;
        const emojisDiferentes = entradas.map(([emoji]) => emoji);
        const minhaEntrada = entradas.find(([, grupo]) => grupo.minha);
        const emojiPrincipal = entradas[0][0];
        const emojiAcionado = minhaEntrada ? minhaEntrada[0] : emojiPrincipal;
        const botao = document.createElement("button");
        botao.type = "button";
        botao.className = "conversa-reacao-contagem";

        if (emojiAnimado && emojisDiferentes.includes(emojiAnimado)) {
            botao.classList.add("conversa-reacao-surgindo");
        }
        if (minhaEntrada) botao.classList.add("minha-reacao");

        if (entradas.length === 1) {
            const [emoji, grupo] = entradas[0];
            botao.textContent = grupo.total >= 2 ? emoji + " " + grupo.total : emoji;
            botao.title = grupo.minha
                ? "Sua reação. Toque para remover."
                : "Reagir com " + emoji;
            botao.setAttribute("aria-label", emoji + ", " + grupo.total + (grupo.total === 1 ? " reação" : " reações"));
        } else if (entradas.length === 2) {
            botao.textContent = emojisDiferentes.join(" ");
            botao.title = "Duas reações diferentes. Toque para alternar sua reação.";
            botao.setAttribute("aria-label", emojisDiferentes.join(" e ") + "; " + totalReacoes + (totalReacoes === 1 ? " reação no total" : " reações no total"));
        } else {
            botao.textContent = emojiPrincipal + " " + totalReacoes;
            botao.title = totalReacoes + (totalReacoes === 1 ? " pessoa reagiu" : " pessoas reagiram") + ". Toque para alternar sua reação.";
            botao.setAttribute("aria-label", emojiPrincipal + "; " + totalReacoes + (totalReacoes === 1 ? " reação no total" : " reações no total"));
        }

        if (entradas.length >= 2 || (entradas.length === 1 && entradas[0][1].total >= 2)) {
            botao.classList.add("combinada");
        }

        botao.addEventListener("click", event => {
            event.stopPropagation();
            alternarReacao(messageId, emojiAcionado);
        });
        area.appendChild(botao);
        area.hidden = false;
    }

    function aplicarReacaoNaMemoria(registro, removida, animar = false) {
        if (!registro || !registro.message_id || !registro.user_id) return;
        let reacoes = reacoesPorMensagem.get(registro.message_id);
        const reacaoAnterior = reacoes?.get(registro.user_id) || null;
        const emojiAnimado = !removida && animar && (!reacaoAnterior || reacaoAnterior.emoji !== registro.emoji)
            ? registro.emoji
            : null;
        if (!reacoes) {
            reacoes = new Map();
            reacoesPorMensagem.set(registro.message_id, reacoes);
        }
        if (removida) {
            reacoes.delete(registro.user_id);
            if (!reacoes.size) reacoesPorMensagem.delete(registro.message_id);
        } else {
            reacoes.set(registro.user_id, registro);
        }
        atualizarResumoReacoes(registro.message_id, emojiAnimado, removida && animar);
    }

    async function alternarReacao(messageId, emoji) {
        if (!usuarioAtual || !conversaId || somenteLeitura || mensagensComReacaoPendente.has(messageId)) return;
        const mensagem = mensagensPorId.get(messageId);
        if (!mensagem || mensagem.deleted_at) return;
        const reacaoAnterior = reacoesPorMensagem.get(messageId)?.get(usuarioAtual.id) || null;
        const remover = Boolean(reacaoAnterior && reacaoAnterior.emoji === emoji);
        const agora = new Date().toISOString();
        const reacaoOtimista = {
            id: reacaoAnterior?.id || "otimista-" + messageId,
            conversation_id: conversaId,
            message_id: messageId,
            user_id: usuarioAtual.id,
            emoji,
            created_at: reacaoAnterior?.created_at || agora,
            updated_at: agora
        };
        mensagensComReacaoPendente.add(messageId);
        if (remover) aplicarReacaoNaMemoria(reacaoAnterior, true);
        else {
            aplicarReacaoNaMemoria(reacaoOtimista, false, true);
            salvarEmojiRecente(emoji);
        }
        fecharPainelReacoes();
        if (seletorEmojis && !seletorEmojis.hidden) fecharSeletorEmoji();
        encerrarModoSelecao();
        try {
            if (remover) {
                const { error } = await supabaseClient.from("message_reactions").delete()
                    .eq("message_id", messageId).eq("user_id", usuarioAtual.id);
                if (error) throw error;
            } else {
                const { data, error } = await supabaseClient.from("message_reactions").upsert({
                    conversation_id: conversaId,
                    message_id: messageId,
                    user_id: usuarioAtual.id,
                    emoji,
                    updated_at: agora
                }, { onConflict: "message_id,user_id" })
                    .select("id,conversation_id,message_id,user_id,emoji,created_at,updated_at").single();
                if (error) throw error;
                aplicarReacaoNaMemoria(data, false);
            }
        } catch (erro) {
            console.error("Erro ao salvar reação da mensagem:", erro);
            if (reacaoAnterior) aplicarReacaoNaMemoria(reacaoAnterior, false);
            else aplicarReacaoNaMemoria(reacaoOtimista, true);
            window.alert("Não foi possível registrar sua reação. A alteração visual foi revertida.");
        } finally {
            mensagensComReacaoPendente.delete(messageId);
        }
    }

    function escolherEmoji(emoji) {
        const alvo = mensagemAlvoReacao;
        if (!alvo) return;
        alternarReacao(alvo, emoji);
    }

    async function carregarReacoes() {
        reacoesPorMensagem.clear();
        const { data, error } = await supabaseClient
            .from("message_reactions")
            .select("id,conversation_id,message_id,user_id,emoji,created_at,updated_at")
            .eq("conversation_id", conversaId);
        if (error) {
            console.error("Não foi possível carregar as reações:", error);
            return;
        }
        (data || []).forEach(registro => {
            if (!reacoesPorMensagem.has(registro.message_id)) {
                reacoesPorMensagem.set(registro.message_id, new Map());
            }
            reacoesPorMensagem.get(registro.message_id).set(registro.user_id, registro);
        });
        lista.querySelectorAll(".conversa-mensagem").forEach(item => atualizarResumoReacoes(item.dataset.messageId));
    }

    if (pesquisaEmojis) pesquisaEmojis.addEventListener("input", renderizarGradeEmojis);
    if (categoriasEmojis) categoriasEmojis.addEventListener("click", event => {
        const botao = event.target.closest("button[data-categoria-emoji]");
        if (!botao) return;
        categoriaEmojiAtiva = botao.dataset.categoriaEmoji;
        if (pesquisaEmojis) pesquisaEmojis.value = "";
        renderizarCategoriasEmojis();
        renderizarGradeEmojis();
    });
    if (gradeEmojis) gradeEmojis.addEventListener("click", event => {
        const botao = event.target.closest("button[data-emoji]");
        if (botao) escolherEmoji(botao.dataset.emoji);
    });
    if (painelReacoesMensagem) painelReacoesMensagem.addEventListener("click", event => {
        const botao = event.target.closest("button");
        if (!botao) return;
        if (botao.classList.contains("conversa-reacao-mais")) abrirSeletorEmojis(mensagemAlvoReacao);
        else if (botao.dataset.emoji) escolherEmoji(botao.dataset.emoji);
    });
    if (fecharSeletorEmojis) fecharSeletorEmojis.addEventListener("click", fecharSeletorEmoji);
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            fecharSeletorEmoji();
            fecharPainelReacoes();
        }
    });
    if (seletorEmojis) seletorEmojis.addEventListener("click", event => {
        if (event.target === seletorEmojis) fecharSeletorEmoji();
    });
    if (painelReacoesMensagem) painelReacoesMensagem.addEventListener("click", event => event.stopPropagation());
    lista.addEventListener("scroll", posicionarPainelReacoes, { passive: true });
    window.addEventListener("resize", posicionarPainelReacoes);
    document.addEventListener("pointerdown", event => {
        if (painelReacoesMensagem?.hidden || seletorEmojis && !seletorEmojis.hidden) return;
        if (event.target.closest("#painelReacoesMensagem")) return;
        if (event.target.closest(".conversa-mensagem.mensagem-selecionada")) return;
        fecharPainelReacoes();
    });

    const mensagensSelecionadas = new Set();

    function atualizarBarraSelecao() {
        if (!mensagensSelecionadas.size) {
            if (cabecalhoConversa) cabecalhoConversa.classList.remove("modo-selecao");
            if (barraSelecaoMensagens) barraSelecaoMensagens.hidden = true;
            lista.querySelectorAll(".conversa-mensagem.mensagem-selecionada").forEach(item => {
                item.classList.remove("mensagem-selecionada");
            });
            return;
        }

        lista.querySelectorAll(".conversa-mensagem").forEach(item => {
            item.classList.toggle("mensagem-selecionada", mensagensSelecionadas.has(item.dataset.messageId));
        });
        if (cabecalhoConversa) cabecalhoConversa.classList.add("modo-selecao");
        if (barraSelecaoMensagens) barraSelecaoMensagens.hidden = false;
        if (contadorMensagensSelecionadas) {
            const total = mensagensSelecionadas.size;
            contadorMensagensSelecionadas.textContent = total === 1 ? "1 selecionada" : total + " selecionadas";
        }
        if (botaoApagarMensagens) botaoApagarMensagens.hidden = somenteLeitura;
    }

    function encerrarModoSelecao() {
        mensagensSelecionadas.clear();
        fecharPainelReacoes();
        atualizarBarraSelecao();
        if (modalAcoesSelecao) modalAcoesSelecao.hidden = true;
    }

    function iniciarSelecaoMensagem(item) {
        if (!item || !item.dataset.messageId) return;
        mensagensSelecionadas.add(item.dataset.messageId);
        if (mensagensSelecionadas.size === 1) abrirPainelReacoes(item);
        requestAnimationFrame(atualizarBarraSelecao);
    }

    function alternarSelecaoMensagem(item) {
        if (!item || !item.dataset.messageId) return;
        const id = item.dataset.messageId;
        if (mensagensSelecionadas.has(id)) {
            mensagensSelecionadas.delete(id);
        } else {
            mensagensSelecionadas.add(id);
        }
        atualizarBarraSelecao();
        fecharPainelReacoes();
    }

    async function persistirSequenciaReacao(messageId, reacaoInicial, reacaoFinal) {
        const mudou = (reacaoInicial?.emoji || null) !== (reacaoFinal?.emoji || null);
        if (!mudou || !usuarioAtual || !conversaId || somenteLeitura || mensagensComReacaoPendente.has(messageId)) return;
        mensagensComReacaoPendente.add(messageId);
        try {
            if (!reacaoFinal) {
                const { error } = await supabaseClient.from("message_reactions").delete()
                    .eq("message_id", messageId).eq("user_id", usuarioAtual.id);
                if (error) throw error;
            } else {
                const { data, error } = await supabaseClient.from("message_reactions").upsert({
                    conversation_id: conversaId,
                    message_id: messageId,
                    user_id: usuarioAtual.id,
                    emoji: reacaoFinal.emoji,
                    updated_at: new Date().toISOString()
                }, { onConflict: "message_id,user_id" })
                    .select("id,conversation_id,message_id,user_id,emoji,created_at,updated_at").single();
                if (error) throw error;
                aplicarReacaoNaMemoria(data, false);
            }
        } catch (erro) {
            console.error("Erro ao salvar sequência de reação:", erro);
            if (reacaoFinal) aplicarReacaoNaMemoria(reacaoFinal, true);
            if (reacaoInicial) aplicarReacaoNaMemoria(reacaoInicial, false);
            else if (reacaoFinal) aplicarReacaoNaMemoria(reacaoFinal, true);
            window.alert("Não foi possível registrar sua reação. A alteração visual foi revertida.");
        } finally {
            mensagensComReacaoPendente.delete(messageId);
        }
    }

    function configurarSelecaoMensagem(item) {
        let temporizadorPressao = null;
        let pontoInicialPressao = null;
        let cliqueDaPressaoLonga = false;
        let ultimoToqueEm = 0;
        let quantidadeToquesRapidos = 0;
        let temporizadorToquesRapidos = null;
        let reacaoInicialSequencia = null;

        function finalizarSequenciaToques() {
            if (temporizadorToquesRapidos !== null) {
                window.clearTimeout(temporizadorToquesRapidos);
                temporizadorToquesRapidos = null;
            }
            const messageId = item.dataset.messageId;
            const reacaoFinal = reacoesPorMensagem.get(messageId)?.get(usuarioAtual?.id) || null;
            const reacaoInicial = reacaoInicialSequencia;
            quantidadeToquesRapidos = 0;
            ultimoToqueEm = 0;
            reacaoInicialSequencia = null;
            persistirSequenciaReacao(messageId, reacaoInicial, reacaoFinal);
        }

        function cancelarSequenciaToques() {
            if (temporizadorToquesRapidos !== null) {
                window.clearTimeout(temporizadorToquesRapidos);
                temporizadorToquesRapidos = null;
            }
            quantidadeToquesRapidos = 0;
            ultimoToqueEm = 0;
        }

        function cancelarPressao() {
            if (temporizadorPressao !== null) {
                window.clearTimeout(temporizadorPressao);
                temporizadorPressao = null;
            }
            item.classList.remove("pressao-pendente");
            pontoInicialPressao = null;
        }

        item.addEventListener("pointerdown", function(event) {
            if (event.pointerType === "mouse" && event.button !== 0) return;
            if (event.target.closest("button, a, input, textarea, select")) return;
            cliqueDaPressaoLonga = false;
            if (mensagensSelecionadas.size) return;

            if (event.pointerType === "touch" && quantidadeToquesRapidos) {
                const intervaloDesdeUltimoToque = Date.now() - ultimoToqueEm;
                if (intervaloDesdeUltimoToque <= 300) {
                    if (temporizadorToquesRapidos !== null) {
                        window.clearTimeout(temporizadorToquesRapidos);
                        temporizadorToquesRapidos = null;
                    }
                } else {
                    finalizarSequenciaToques();
                }
            }

            cancelarPressao();
            pontoInicialPressao = { x: event.clientX, y: event.clientY };
            item.classList.add("pressao-pendente");

            temporizadorPressao = window.setTimeout(function() {
                temporizadorPressao = null;
                cliqueDaPressaoLonga = true;
                pontoInicialPressao = null;
                item.classList.remove("pressao-pendente");
                iniciarSelecaoMensagem(item);
            }, 260);
        });

        item.addEventListener("pointermove", function(event) {
            if (!pontoInicialPressao) return;
            const deslocamentoX = Math.abs(event.clientX - pontoInicialPressao.x);
            const deslocamentoY = Math.abs(event.clientY - pontoInicialPressao.y);
            if (deslocamentoX > 12 || deslocamentoY > 12) cancelarPressao();
        });

        item.addEventListener("pointerup", function(event) {
            const toqueValido = Boolean(pontoInicialPressao);
            cancelarPressao();
            if (event.pointerType === "touch" && toqueValido) {
                const messageId = item.dataset.messageId;
                if (quantidadeToquesRapidos === 0) {
                    reacaoInicialSequencia = reacoesPorMensagem.get(messageId)?.get(usuarioAtual?.id) || null;
                }
                ultimoToqueEm = Date.now();
                quantidadeToquesRapidos += 1;

                // Cada par completo atualiza a reação imediatamente para acompanhar
                // visualmente a sequência; a gravação no banco ocorre uma única vez ao final.
                if (quantidadeToquesRapidos % 2 === 0) {
                    const atual = reacoesPorMensagem.get(messageId)?.get(usuarioAtual.id) || null;
                    if (atual?.emoji === "❤️") {
                        aplicarReacaoNaMemoria(atual, true, true);
                    } else {
                        const agora = new Date().toISOString();
                        aplicarReacaoNaMemoria({
                            id: atual?.id || "sequencia-" + messageId,
                            conversation_id: conversaId,
                            message_id: messageId,
                            user_id: usuarioAtual.id,
                            emoji: "❤️",
                            created_at: atual?.created_at || agora,
                            updated_at: agora
                        }, false, true);
                    }
                }

                if (temporizadorToquesRapidos !== null) {
                    window.clearTimeout(temporizadorToquesRapidos);
                }
                // Aguarda o fim da sequência; a janela entre toques continua sendo 300ms.
                temporizadorToquesRapidos = window.setTimeout(finalizarSequenciaToques, 350);
            }
        });
        item.addEventListener("pointercancel", function() {
            finalizarSequenciaToques();
            cancelarPressao();
        });
        item.addEventListener("pointerleave", function(event) {
            if (event.pointerType === "mouse") cancelarPressao();
        });
        item.addEventListener("contextmenu", function(event) {
            event.preventDefault();
        });
        item.addEventListener("click", function(event) {
            if (event.target.closest("button, a, input, textarea, select")) return;
            if (cliqueDaPressaoLonga) {
                cliqueDaPressaoLonga = false;
                return;
            }
            if (mensagensSelecionadas.size) alternarSelecaoMensagem(item);
        });
    }

    function abrirModalAcoesSelecao() {
        if (!mensagensSelecionadas.size || !modalAcoesSelecao) return;
        const mensagens = Array.from(mensagensSelecionadas)
            .map(id => mensagensPorId.get(id))
            .filter(Boolean);
        const todasSaoMinhas = mensagens.length > 0 && mensagens.every(mensagem => mensagem.sender_id === usuarioAtual.id);
        const total = mensagens.length;
        if (textoAcoesSelecao) {
            textoAcoesSelecao.textContent = total === 1
                ? "Escolha como deseja apagar a mensagem selecionada."
                : "Escolha como deseja apagar as " + total + " mensagens selecionadas.";
        }
        if (botaoApagarSelecaoMim) botaoApagarSelecaoMim.hidden = somenteLeitura;
        if (botaoApagarSelecaoTodos) botaoApagarSelecaoTodos.hidden = somenteLeitura || !todasSaoMinhas;
        modalAcoesSelecao.hidden = false;
    }

    async function copiarMensagensSelecionadas() {
        const itens = Array.from(lista.querySelectorAll(".conversa-mensagem"))
            .filter(item => mensagensSelecionadas.has(item.dataset.messageId));
        const texto = itens
            .map(item => mensagensPorId.get(item.dataset.messageId)?.body || "")
            .filter(Boolean)
            .join("\n");
        if (!texto) return;

        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                await navigator.clipboard.writeText(texto);
                return;
            }

            const campoTemporario = document.createElement("textarea");
            campoTemporario.value = texto;
            campoTemporario.setAttribute("readonly", "");
            campoTemporario.style.position = "fixed";
            campoTemporario.style.top = "0";
            campoTemporario.style.left = "-9999px";
            campoTemporario.style.opacity = "0";
            document.body.appendChild(campoTemporario);
            campoTemporario.focus();
            campoTemporario.select();
            campoTemporario.setSelectionRange(0, campoTemporario.value.length);

            const copiado = document.execCommand("copy");
            campoTemporario.remove();

            if (!copiado) throw new Error("O navegador recusou a cópia.");
        } catch (erro) {
            console.error("Não foi possível copiar as mensagens selecionadas:", erro);
            window.alert("Não foi possível copiar as mensagens neste navegador.");
        }
    }

    async function apagarMensagensSelecionadas(acao) {
        if (!mensagensSelecionadas.size || somenteLeitura) return;
        const ids = Array.from(mensagensSelecionadas);
        const rotulo = acao === "todos" ? "para todos" : "somente para você";
        if (!window.confirm("Apagar " + ids.length + (ids.length === 1 ? " mensagem " : " mensagens ") + rotulo + "?")) return;

        if (botaoApagarSelecaoMim) botaoApagarSelecaoMim.disabled = true;
        if (botaoApagarSelecaoTodos) botaoApagarSelecaoTodos.disabled = true;
        if (modalAcoesSelecao) modalAcoesSelecao.hidden = true;

        let removidas = 0;
        let erroExclusao = null;
        const nomeRpc = acao === "todos" ? "delete_chat_message_for_everyone" : "hide_chat_message";

        for (const id of ids) {
            const mensagem = mensagensPorId.get(id);
            if (!mensagem) continue;
            if (acao === "todos" && mensagem.sender_id !== usuarioAtual.id) continue;

            const { error } = await supabaseClient.rpc(nomeRpc, { p_message_id: id });
            if (error) {
                erroExclusao = error;
                break;
            }
            removerMensagemDaTela(id);
            removidas++;
        }

        if (botaoApagarSelecaoMim) botaoApagarSelecaoMim.disabled = false;
        if (botaoApagarSelecaoTodos) botaoApagarSelecaoTodos.disabled = false;

        if (erroExclusao) {
            console.error("Erro ao apagar mensagens selecionadas:", erroExclusao);
            window.alert(removidas
                ? removidas + " mensagem(ns) apagada(s). Não foi possível concluir as demais."
                : "Não foi possível apagar as mensagens selecionadas.");
        }
        if (!mensagensSelecionadas.size) encerrarModoSelecao();
        else atualizarBarraSelecao();
    }

    if (botaoCancelarSelecao) botaoCancelarSelecao.addEventListener("click", encerrarModoSelecao);
    if (botaoCopiarMensagens) botaoCopiarMensagens.addEventListener("click", copiarMensagensSelecionadas);
    if (botaoApagarMensagens) botaoApagarMensagens.addEventListener("click", abrirModalAcoesSelecao);
    if (botaoCancelarAcoesSelecao) botaoCancelarAcoesSelecao.addEventListener("click", () => {
        if (modalAcoesSelecao) modalAcoesSelecao.hidden = true;
    });
    if (modalAcoesSelecao) modalAcoesSelecao.addEventListener("click", event => {
        if (event.target === modalAcoesSelecao) modalAcoesSelecao.hidden = true;
    });
    if (botaoApagarSelecaoMim) botaoApagarSelecaoMim.addEventListener("click", () => apagarMensagensSelecionadas("mim"));
    if (botaoApagarSelecaoTodos) botaoApagarSelecaoTodos.addEventListener("click", () => apagarMensagensSelecionadas("todos"));

    document.addEventListener("keydown", function(event) {
        if (event.key !== "Escape") return;
        if (modalAcoesSelecao && !modalAcoesSelecao.hidden) {
            modalAcoesSelecao.hidden = true;
        } else if (mensagensSelecionadas.size) {
            encerrarModoSelecao();
        }
    });

    function renderizarMensagem(mensagem, animarEntrada = false) {
        if (!mensagem || mensagensRenderizadas.has(mensagem.id) || mensagensOcultasPendentes.has(mensagem.id)) return;
        mensagensRenderizadas.add(mensagem.id);
        mensagensPorId.set(mensagem.id, mensagem);

        const avisoVazio = lista.querySelector(".conversa-estado");
        if (avisoVazio) avisoVazio.remove();

        const item = document.createElement("article");
        item.className = "conversa-mensagem " + (mensagem.sender_id === usuarioAtual.id ? "enviada" : "recebida");
        if (animarEntrada) item.classList.add("conversa-mensagem-entrando");
        item.dataset.messageId = mensagem.id;

        const marcadorSolicitacao = /^\[\[TEACHER_REQUEST:([0-9a-f-]{36})\]\]\r?\n?/i.exec(mensagem.body || "");
        const ehSolicitacaoProfessor = Boolean(marcadorSolicitacao);
        const marcadorDesafio = /^\[\[FRIEND_CHALLENGE:([0-9a-f-]{36})\]\]\r?\n?/i.exec(mensagem.body || "");
        const ehConviteDesafio = Boolean(marcadorDesafio);
        const corpoMensagem = (mensagem.body || "").replace(/^\[\[(?:MA_BOT_WELCOME_V1|MA_BOT_SUPPORT_CHOICE_V1:(?:platform|account|premium|teacher|admin)|MA_BOT_SUPPORT_V1:(?:platform|account|premium|teacher|admin))\]\]\r?\n?/i, "");
        const texto = document.createElement(ehSolicitacaoProfessor || ehConviteDesafio ? "div" : "span");
        texto.className = "conversa-texto";
        texto.textContent = ehSolicitacaoProfessor
            ? mensagem.body.slice(marcadorSolicitacao[0].length)
            : corpoMensagem;

        if (ehSolicitacaoProfessor) {
            item.classList.add("conversa-mensagem-solicitacao");
            item.appendChild(texto);

            if (usuarioAtualEhDev && mensagem.sender_id !== usuarioAtual.id) {
                const acoes = document.createElement("div");
                acoes.className = "conversa-acoes-solicitacao";
                acoes.textContent = "Verificando solicitação...";
                item.appendChild(acoes);
                renderizarAcoesSolicitacaoProfessor(marcadorSolicitacao[1], mensagem.id, acoes);
            }
        } else if (ehConviteDesafio) {
            item.classList.add("conversa-mensagem-desafio");
            texto.textContent = mensagem.body.slice(marcadorDesafio[0].length);
            item.appendChild(texto);
            const acoes = document.createElement("div");
            acoes.className = "conversa-acoes-desafio";
            acoes.textContent = "Verificando convite...";
            item.appendChild(acoes);
            if (somenteLeitura) {
                acoes.textContent = "Convites não podem ser aceitos durante o período de recuperação da amizade.";
            } else {
                renderizarAcoesConviteDesafio(marcadorDesafio[1], acoes);
            }
        } else {
            item.appendChild(texto);
        }
        configurarSelecaoMensagem(item);
        const areaReacoes = document.createElement("div");
        areaReacoes.className = "conversa-reacoes";
        areaReacoes.hidden = true;
        item.appendChild(areaReacoes);

        const chaveData = obterChaveDataMensagem(mensagem.created_at);
        item.dataset.dateKey = chaveData || "";

        const distanciaAteOFim = lista.scrollHeight - lista.scrollTop - lista.clientHeight;
        const conversaEstavaNoFim = !lista.hidden && distanciaAteOFim <= 80;
        const mensagensAnteriores = lista.querySelectorAll(".conversa-mensagem");
        const ultimaMensagem = mensagensAnteriores[mensagensAnteriores.length - 1];
        const ultimaChaveData = ultimaMensagem ? ultimaMensagem.dataset.dateKey : null;

        if (chaveData && chaveData !== ultimaChaveData) {
            const marcadorData = document.createElement("div");
            marcadorData.className = "conversa-separador-data";
            marcadorData.dataset.dateKey = chaveData;
            const textoData = document.createElement("span");
            textoData.textContent = formatarMarcadorDataMensagem(mensagem.created_at);
            marcadorData.appendChild(textoData);
            lista.appendChild(marcadorData);
        }

        lista.appendChild(item);
        atualizarResumoReacoes(mensagem.id);
        atualizarIndicadorVisto();
        if (conversaEstavaNoFim) rolarParaFim();
    }
    async function marcarConversaComoLida() {
        if (!contatoId) return;
        const { error } = await supabaseClient.rpc("mark_conversation_read", {
            p_contact_id: contatoId
        });
        if (error) {
            console.error("Não foi possível marcar as mensagens como lidas:", error);
        }
    }

    async function carregarUltimaLeituraContato() {
        const { data, error } = await supabaseClient
            .from("conversation_reads")
            .select("last_read_at")
            .eq("conversation_id", conversaId)
            .eq("user_id", contatoId)
            .maybeSingle();

        if (error) {
            console.error("Não foi possível carregar a confirmação de leitura:", error);
            return;
        }

        ultimoVistoEm = data ? data.last_read_at : null;
        atualizarIndicadorVisto();
    }

    async function carregarMensagens() {
        const { data, error } = await supabaseClient.rpc(
            "get_conversation_messages",
            { p_contact_id: contatoId }
        );

        if (error) throw error;
        lista.replaceChildren();
        mensagensRenderizadas.clear();
        mensagensPorId.clear();
        (data || []).forEach(renderizarMensagem);
        atualizarEstadoVazio();
        estado.hidden = true;
        lista.hidden = false;
        formulario.hidden = false;
        atualizarLimiteMensagens();
        rolarParaFim();
    }

    async function iniciarConversa() {
        if (!contatoPorId && !/^[a-z0-9_]{3,20}$/.test(username)) {
            mostrarEstado("O endereço desta conversa é inválido.", true);
            return;
        }

        const { data: sessao, error: erroSessao } = await supabaseClient.auth.getUser();
        if (erroSessao || !sessao.user) throw new Error("Sua sessão expirou. Entre novamente.");

        usuarioAtual = sessao.user;

        const { data: perfilAtual, error: erroPerfilAtual } = await supabaseClient
            .from("profiles")
            .select("tipo_usuario")
            .eq("id", usuarioAtual.id)
            .single();

        if (erroPerfilAtual || !perfilAtual) {
            throw new Error("Não foi possível identificar as permissões da sua conta.");
        }

        usuarioAtualEhDev = perfilAtual.tipo_usuario === "dev";

        let perfil;
        if (contatoPorId) {
            const { data, error } = await supabaseClient.rpc(
                "get_chat_contact_profile",
                { p_contact_id: contatoIdParam }
            );
            if (error) throw error;
            perfil = Array.isArray(data) ? data[0] : data;
        } else {
            const { data, error } = await supabaseClient.rpc(
                "get_public_profile",
                { p_username: username }
            );
            if (error) throw error;
            perfil = Array.isArray(data) ? data[0] : data;

            // Compatibilidade com links antigos de conversa que ainda usam ?usuario=.
            if (!perfil) {
                const { data: contatoData, error: contatoError } = await supabaseClient.rpc(
                    "get_chat_contact_profile_by_username",
                    { p_username: username }
                );
                if (contatoError) throw contatoError;
                perfil = Array.isArray(contatoData) ? contatoData[0] : contatoData;
            }
        }

        if (!perfil || perfil.id === usuarioAtual.id) throw new Error("Perfil não encontrado ou conversa indisponível.");

        contatoId = perfil.id;
        contatoEhDev = perfil.tipo_usuario === "dev";
        contatoBloqueouUsuario = Boolean(perfil.is_blocked);

        const { data: idConversa, error: conversaErro } = await supabaseClient.rpc(
            "get_friend_conversation_id",
            { p_contact_id: contatoId }
        );
        if (conversaErro) throw conversaErro;
        if (!idConversa) throw new Error("A conversa não está disponível.");
        conversaId = idConversa;

        try {
            await carregarFundoConversa();
        } catch (erroFundo) {
            console.error("Não foi possível carregar o plano de fundo salvo:", erroFundo);
            caminhoFundoConversa = null;
            aplicarUrlFundoConversa(null);
        }

        const { data: statusBloqueio, error: erroStatusBloqueio } = await supabaseClient.rpc(
            "get_chat_block_status",
            { p_contact_id: contatoId }
        );
        if (erroStatusBloqueio) throw erroStatusBloqueio;
        const bloqueio = Array.isArray(statusBloqueio) ? statusBloqueio[0] : statusBloqueio;
        bloqueadoPorMim = Boolean(bloqueio?.blocked_by_me);
        contatoBloqueouUsuario = contatoBloqueouUsuario || Boolean(bloqueio?.blocked_me);
        atualizarMenuBloqueio();

        const { data: leituraRestrita, error: erroLeituraRestrita } = await supabaseClient.rpc(
            "get_chat_conversation_read_only",
            { p_contact_id: contatoId }
        );
        if (erroLeituraRestrita) throw erroLeituraRestrita;

        somenteLeitura = Boolean(leituraRestrita);
        if (somenteLeitura) {
            campo.disabled = true;
            botaoEnviar.disabled = true;
            campo.placeholder = contatoBloqueouUsuario || bloqueadoPorMim
                ? "Conversa bloqueada"
                : "Somente leitura durante o prazo de recuperação";
            campo.setAttribute("aria-label", "Conversa em modo de leitura");
        }

        nomeContato.textContent = contatoBloqueouUsuario ? "user" : (perfil.display_name || "Usuário");
        nomeContato.classList.toggle("sem-perfil", contatoBloqueouUsuario);
        if (contatoBloqueouUsuario) {
            nomeContato.removeAttribute("href");
            nomeContato.setAttribute("aria-label", "Usuário indisponível");
            usernameContato.textContent = "";
            usernameContato.hidden = true;
            const iconePadrao = document.createElement("i");
            iconePadrao.setAttribute("data-lucide", "user-round");
            avatarContato.replaceChildren(iconePadrao);
        } else {
            if (perfil.tipo_usuario === "dev") {
                const verificado = document.createElement("i");
                verificado.setAttribute("data-lucide", "badge-check");
                verificado.className = perfil.id === DEV_PRINCIPAL_ID
                    ? "chat-dev-verificado chat-dev-verificado-principal"
                    : "chat-dev-verificado chat-dev-verificado-equipe";
                verificado.setAttribute("role", "img");
                verificado.setAttribute("aria-label", perfil.id === DEV_PRINCIPAL_ID
                    ? "Conta DEV principal verificada"
                    : "Conta DEV verificada");
                verificado.title = perfil.id === DEV_PRINCIPAL_ID ? "DEV principal" : "DEV";
                nomeContato.appendChild(verificado);
            }
            nomeContato.href = "perfil-publico.html?usuario=" + encodeURIComponent(perfil.username);
            usernameContato.textContent = "@" + perfil.username;
            usernameContato.hidden = false;

            if (perfil.avatar_path) {
                const fotoUrl = supabaseClient.storage.from("avatars").getPublicUrl(perfil.avatar_path).data.publicUrl;
                const foto = document.createElement("img");
                foto.src = fotoUrl;
                foto.alt = "";
                foto.loading = "eager";
                foto.decoding = "async";
                foto.fetchPriority = "high";
                avatarContato.replaceChildren(foto);
            }
            if (window.atualizarIndicadorPresenca) {
                window.atualizarIndicadorPresenca(avatarContato, contatoId);
            }
        }
        if (window.lucide && typeof window.lucide.createIcons === "function") {
            window.lucide.createIcons();
        }

        carregandoHistorico = true;
        mensagensPendentes = [];

        await supabaseClient.realtime.setAuth();
        canalMensagens = supabaseClient
            .channel("conversation:" + conversaId, { config: { private: true } })
            .on("broadcast", {
                event: "message_deleted"
            }, payload => {
                const dados = payload.payload || payload;
                if (dados.message_id) removerMensagemDaTela(dados.message_id);
            })
            .on("broadcast", {
                event: "chat_block_changed"
            }, payload => {
                const dados = payload.payload || payload;
                if (dados.target_user_id === usuarioAtual?.id) {
                    window.location.reload();
                }
            })
            .on("postgres_changes", {
                event: "INSERT",
                schema: "public",
                table: "messages",
                filter: "conversation_id=eq." + conversaId
            }, payload => {
                if (carregandoHistorico) {
                    mensagensPendentes.push(payload.new);
                } else {
                    renderizarMensagem(payload.new, true);
                    if (payload.new.sender_id !== usuarioAtual.id) {
                        marcarConversaComoLida();
                    }
                }
            })
            .on("postgres_changes", {
                event: "UPDATE",
                schema: "public",
                table: "messages",
                filter: "conversation_id=eq." + conversaId
            }, payload => {
                if (payload.new.deleted_at) {
                    removerMensagemDaTela(payload.new.id);
                }
            })
            .on("postgres_changes", {
                event: "*",
                schema: "public",
                table: "message_reactions",
                filter: "conversation_id=eq." + conversaId
            }, payload => {
                if (payload.eventType === "DELETE") {
                    aplicarReacaoNaMemoria(payload.old, true);
                } else if (payload.new) {
                    aplicarReacaoNaMemoria(payload.new, false, true);
                }
            })
            .on("postgres_changes", {
                event: "INSERT",
                schema: "public",
                table: "message_hidden",
                filter: "user_id=eq." + usuarioAtual.id
            }, payload => {
                removerMensagemDaTela(payload.new.message_id);
            })
            .on("postgres_changes", {
                event: "*",
                schema: "public",
                table: "conversation_reads",
                filter: "conversation_id=eq." + conversaId
            }, payload => {
                const registro = payload.new || payload.old;
                if (registro && registro.user_id === contatoId && payload.eventType !== "DELETE") {
                    ultimoVistoEm = registro.last_read_at;
                    atualizarIndicadorVisto();
                }
            })
            .subscribe(status => {
                if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                    console.error("Não foi possível conectar as atualizações em tempo real:", status);
                }
            });

        await carregarMensagens();
        carregarEmojisRecentes();
        await carregarReacoes();
        await marcarConversaComoLida();
        await carregarUltimaLeituraContato();
        // Atualiza o texto com frequência para acompanhar a mudança de minuto.
        intervaloRecibo = window.setInterval(atualizarIndicadorVisto, 15000);
        carregandoHistorico = false;
        const recebeuDuranteCarregamento = mensagensPendentes.some(
            mensagem => mensagem.sender_id !== usuarioAtual.id
        );
        mensagensPendentes.forEach(mensagem => renderizarMensagem(mensagem, true));
        mensagensPendentes = [];
        if (recebeuDuranteCarregamento) {
            await marcarConversaComoLida();
        }
    }

    // Evita que o toque no botão tire o foco do campo antes do clique.
    // Isso impede que o blur feche o teclado e desloque o botão antes do envio.
    botaoEnviar.addEventListener("pointerdown", function(event) {
        if (event.pointerType === "touch" || event.pointerType === "pen") {
            event.preventDefault();
        }
    });

    formulario.addEventListener("submit", async function (event) {
        event.preventDefault();
        const body = campo.value.trim();
        if (!body || !conversaId || !usuarioAtual || botaoEnviar.disabled) return;

        botaoEnviar.disabled = true;
        try {
            const { data: messageId, error } = await supabaseClient.rpc("send_chat_message", {
                p_contact_id: contatoId,
                p_body: body
            });

            if (error) {
                console.error("Erro ao enviar mensagem:", error);
                mostrarEstado(
                    error.code === "42501"
                        ? "O envio foi bloqueado porque vocês não têm mais uma amizade ativa."
                        : "Não foi possível enviar a mensagem. Tente novamente.",
                    true
                );
                return;
            }

            campo.value = "";
            ajustarAlturaCampoMensagem();
            campo.focus();

            if (window.maPushNotifications && messageId) {
                window.maPushNotifications.enviarEvento("message", { message_id: messageId });
            }
        } catch (erro) {
            console.error("Falha de comunicação ao enviar mensagem:", erro);
            mostrarEstado("Não foi possível enviar a mensagem. Verifique sua conexão e tente novamente.", true);
        } finally {
            if (!somenteLeitura) botaoEnviar.disabled = false;
        }
    });

    window.addEventListener("beforeunload", function () {
        if (canalMensagens && supabaseClient) supabaseClient.removeChannel(canalMensagens);
        if (intervaloRecibo) window.clearInterval(intervaloRecibo);
    });

    if (!supabaseClient) {
        mostrarEstado("Não foi possível conectar ao serviço de mensagens.", true);
        return;
    }

    iniciarConversa().then(function () {
        if (mensagemInicial && !somenteLeitura && !campo.disabled) {
            campo.value = mensagemInicial;
            ajustarAlturaCampoMensagem();
        }
    }).catch(function (erro) {
        console.error("Erro ao abrir conversa:", erro);
        mostrarEstado(erro.message || "Não foi possível abrir esta conversa.", true);
    });

    if (window.lucide) atualizarIcones();
})();