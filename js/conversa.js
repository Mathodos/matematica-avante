(function () {
    const parametros = new URLSearchParams(window.location.search);
    const username = (parametros.get("usuario") || "").trim().replace(/^@/, "").toLowerCase();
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

    function formatarHorario(data) {
        return new Date(data).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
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
        atualizarBarraSelecao();
        if (modalAcoesSelecao) modalAcoesSelecao.hidden = true;
    }

    function iniciarSelecaoMensagem(item) {
        if (!item || !item.dataset.messageId) return;
        mensagensSelecionadas.add(item.dataset.messageId);
        atualizarBarraSelecao();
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
    }

    function configurarSelecaoMensagem(item) {
        let temporizadorPressao = null;
        let pontoInicialPressao = null;
        let cliqueDaPressaoLonga = false;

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

            cancelarPressao();
            pontoInicialPressao = { x: event.clientX, y: event.clientY };
            item.classList.add("pressao-pendente");

            temporizadorPressao = window.setTimeout(function() {
                temporizadorPressao = null;
                cliqueDaPressaoLonga = true;
                iniciarSelecaoMensagem(item);
            }, 400);
        });

        item.addEventListener("pointermove", function(event) {
            if (!pontoInicialPressao) return;
            const deslocamentoX = Math.abs(event.clientX - pontoInicialPressao.x);
            const deslocamentoY = Math.abs(event.clientY - pontoInicialPressao.y);
            if (deslocamentoX > 12 || deslocamentoY > 12) cancelarPressao();
        });

        item.addEventListener("pointerup", cancelarPressao);
        item.addEventListener("pointercancel", cancelarPressao);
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

    const BOT_ATENDIMENTO_ID = "3e738962-1b4a-4380-a998-8e6fdbf9b291";

    async function selecionarAssuntoAtendimento(topico, botaoSelecionado, containerOpcoes) {
        if (!usuarioAtual || contatoId !== BOT_ATENDIMENTO_ID || !botaoSelecionado || botaoSelecionado.disabled) return;
        const cartao = botaoSelecionado.closest(".conversa-atendimento-cartao");
        const status = cartao ? cartao.querySelector(".conversa-atendimento-status") : null;
        const botoes = containerOpcoes ? Array.from(containerOpcoes.querySelectorAll("button")) : [botaoSelecionado];
        botoes.forEach(botao => { botao.disabled = true; });
        if (status) {
            status.hidden = false;
            status.textContent = "Enviando sua escolha...";
        }

        try {
            const { error } = await supabaseClient.rpc("ma_select_mat_avante_support_topic", {
                p_topic: topico
            });
            if (error) throw error;
            if (status) status.textContent = "Sua escolha foi enviada.";
        } catch (erro) {
            console.error("Erro ao selecionar assunto do atendimento:", erro);
            botoes.forEach(botao => { botao.disabled = false; });
            if (status) status.textContent = erro.message || "Não foi possível registrar sua escolha. Tente novamente.";
        }
    }

    function renderizarMensagem(mensagem) {
        if (!mensagem || mensagensRenderizadas.has(mensagem.id) || mensagensOcultasPendentes.has(mensagem.id)) return;
        mensagensRenderizadas.add(mensagem.id);
        mensagensPorId.set(mensagem.id, mensagem);

        const avisoVazio = lista.querySelector(".conversa-estado");
        if (avisoVazio) avisoVazio.remove();

        const item = document.createElement("article");
        item.className = "conversa-mensagem " + (mensagem.sender_id === usuarioAtual.id ? "enviada" : "recebida");
        item.dataset.messageId = mensagem.id;

        const marcadorAtendimento = /^\[\[MA_BOT_WELCOME_V1\]\]\r?\n?/i.exec(mensagem.body || "");
        const ehAtendimento = Boolean(marcadorAtendimento);
        const marcadorSolicitacao = /^\[\[TEACHER_REQUEST:([0-9a-f-]{36})\]\]\r?\n?/i.exec(mensagem.body || "");
        const ehSolicitacaoProfessor = Boolean(marcadorSolicitacao);
        const marcadorDesafio = /^\[\[FRIEND_CHALLENGE:([0-9a-f-]{36})\]\]\r?\n?/i.exec(mensagem.body || "");
        const ehConviteDesafio = Boolean(marcadorDesafio);

        const marcadorEscolhaAtendimento = /^\[\[MA_BOT_SUPPORT_CHOICE_V1:(platform|account|premium|teacher|admin)\]\]\r?\n?/i.exec(mensagem.body || "");
        const marcadorRespostaAtendimento = /^\[\[MA_BOT_SUPPORT_V1:(platform|account|premium|teacher|admin)\]\]\r?\n?/i.exec(mensagem.body || "");
        const ehEscolhaAtendimento = Boolean(marcadorEscolhaAtendimento);
        const ehRespostaAtendimento = Boolean(marcadorRespostaAtendimento);
        const texto = document.createElement(ehSolicitacaoProfessor || ehConviteDesafio || ehRespostaAtendimento ? "div" : "span");
        texto.className = "conversa-texto";
        texto.textContent = ehSolicitacaoProfessor
            ? mensagem.body.slice(marcadorSolicitacao[0].length)
            : ehEscolhaAtendimento
                ? mensagem.body.slice(marcadorEscolhaAtendimento[0].length)
                : ehRespostaAtendimento
                    ? mensagem.body.slice(marcadorRespostaAtendimento[0].length)
                    : mensagem.body;

        const horario = document.createElement("time");
        horario.className = "conversa-horario";
        horario.dateTime = mensagem.created_at;
        horario.textContent = formatarHorario(mensagem.created_at);

        if (ehAtendimento || ehRespostaAtendimento) {
            item.classList.add("conversa-mensagem-atendimento");
            const cartao = document.createElement("div");
            cartao.className = "conversa-atendimento-cartao";
            const tituloAtendimento = document.createElement("strong");
            tituloAtendimento.className = "conversa-atendimento-titulo";
            tituloAtendimento.textContent = "Atendimento Matemática Avante";
            const saudacaoAtendimento = document.createElement("p");
            saudacaoAtendimento.className = "conversa-atendimento-saudacao";
            const instrucaoAtendimento = document.createElement("p");
            instrucaoAtendimento.className = "conversa-atendimento-instrucao";
            const opcoesAtendimento = document.createElement("div");
            opcoesAtendimento.className = "conversa-atendimento-opcoes";

            if (ehAtendimento) {
                saudacaoAtendimento.textContent = "Olá! Seja bem-vindo(a) ao atendimento do Matemática Avante.";
                instrucaoAtendimento.textContent = "Como podemos ajudar você?";
                [
                    { id: "platform", label: "Dúvidas sobre a plataforma" },
                    { id: "account", label: "Problemas com minha conta" },
                    { id: "premium", label: "Dúvidas sobre Premium" },
                    { id: "teacher", label: "Quero ser professor" },
                    { id: "admin", label: "Falar com um administrador" }
                ].forEach(function(opcao) {
                    const botaoOpcao = document.createElement("button");
                    botaoOpcao.type = "button";
                    botaoOpcao.className = "conversa-atendimento-opcao";
                    botaoOpcao.textContent = opcao.label;
                    botaoOpcao.dataset.supportTopic = opcao.id;
                    botaoOpcao.disabled = contatoId !== BOT_ATENDIMENTO_ID || mensagem.sender_id !== BOT_ATENDIMENTO_ID;
                    botaoOpcao.setAttribute("aria-disabled", String(botaoOpcao.disabled));
                    botaoOpcao.addEventListener("click", function() {
                        selecionarAssuntoAtendimento(opcao.id, botaoOpcao, opcoesAtendimento);
                    });
                    opcoesAtendimento.appendChild(botaoOpcao);
                });
            } else {
                saudacaoAtendimento.textContent = texto.textContent;
                instrucaoAtendimento.textContent = "Selecione uma opção para identificar melhor o assunto.";
                const opcoesPorTema = {
                    platform: [
                        "Navegação e primeiros passos",
                        "Matérias e conteúdos",
                        "Níveis, fases e desbloqueios",
                        "Atividades, questões e respostas",
                        "XP, progresso, níveis e conquistas",
                        "Perfil e personalização",
                        "Amizades, mensagens e desafios",
                        "Erro ou outra dúvida da plataforma"
                    ],
                    account: [
                        "Não consigo entrar na minha conta",
                        "Esqueci ou quero alterar minha senha",
                        "Problemas no cadastro ou e-mail",
                        "Alterar nome de usuário ou dados do perfil",
                        "Foto, biografia ou link do perfil",
                        "Notificações não funcionam",
                        "Segurança, sessão ou acesso suspeito",
                        "Outro problema com a conta"
                    ],
                    premium: [
                        "Conhecer planos e benefícios",
                        "Preço e formas de pagamento",
                        "Pagamento realizado, mas Premium não liberou",
                        "Não consigo acessar níveis ou recursos Premium",
                        "Temas e personalização Premium",
                        "Renovação, cancelamento ou cobrança",
                        "Outro problema com Premium"
                    ],
                    teacher: [
                        "Quais são os requisitos para ser professor?",
                        "Como enviar minha solicitação?",
                        "Como editar ou complementar minha solicitação?",
                        "Minha solicitação está em análise",
                        "Minha solicitação foi aprovada",
                        "Minha solicitação foi recusada",
                        "Não consigo acessar o painel do professor",
                        "Outra dúvida sobre professores"
                    ],
                    admin: [
                        "Relatar um bug ou erro técnico",
                        "Problema que impede o acesso à plataforma",
                        "Denunciar comportamento ou conteúdo",
                        "Segurança ou privacidade da conta",
                        "Problema com pagamento ou Premium",
                        "Enviar sugestão ou ideia",
                        "Solicitação especial ou parceria",
                        "Outro assunto"
                    ]
                };
                (opcoesPorTema[marcadorRespostaAtendimento[1]] || []).forEach(function(opcao) {
                    const botaoOpcao = document.createElement("button");
                    botaoOpcao.type = "button";
                    botaoOpcao.className = "conversa-atendimento-opcao conversa-atendimento-subopcao";
                    botaoOpcao.textContent = opcao;
                    botaoOpcao.disabled = true;
                    botaoOpcao.setAttribute("aria-disabled", "true");
                    opcoesAtendimento.appendChild(botaoOpcao);
                });
            }

            const statusAtendimento = document.createElement("p");
            statusAtendimento.className = "conversa-atendimento-status";
            statusAtendimento.setAttribute("role", "status");
            statusAtendimento.hidden = true;
            cartao.append(tituloAtendimento, saudacaoAtendimento, instrucaoAtendimento, opcoesAtendimento, statusAtendimento);
            item.append(cartao, horario);
        } else if (ehEscolhaAtendimento) {
            item.append(texto, horario);
        } else if (ehSolicitacaoProfessor) {
            item.classList.add("conversa-mensagem-solicitacao");
            item.append(texto, horario);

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
            item.append(texto, horario);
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
            item.append(texto, horario);
            configurarSelecaoMensagem(item);
        }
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
                    renderizarMensagem(payload.new);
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
        await marcarConversaComoLida();
        await carregarUltimaLeituraContato();
        // Atualiza o texto com frequência para acompanhar a mudança de minuto.
        intervaloRecibo = window.setInterval(atualizarIndicadorVisto, 15000);
        carregandoHistorico = false;
        const recebeuDuranteCarregamento = mensagensPendentes.some(
            mensagem => mensagem.sender_id !== usuarioAtual.id
        );
        mensagensPendentes.forEach(renderizarMensagem);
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

    iniciarConversa().catch(function (erro) {
        console.error("Erro ao abrir conversa:", erro);
        mostrarEstado(erro.message || "Não foi possível abrir esta conversa.", true);
    });

    if (window.lucide) atualizarIcones();
})();