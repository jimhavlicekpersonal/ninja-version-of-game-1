# Português (Brasil) — decisões de tradução

Português do Brasil com você (verbos na terceira pessoa), também oferecido a Portugal e à África lusófona: quando as variantes diferem, vale a palavra brasileira (tela, celular, baixar, fumaça, pipa, curinga). Ortografia do Acordo de 1990. Texto em Unicode NFC. O idioma é uma preferência do aparelho; nunca muda identificadores, regras, batalhas, nomes escolhidos por jogadores nem chat escrito por pessoas.

| Inglês | Português |
|---|---|
| Clan Keep / Keep | Fortaleza do Clã / Fortaleza |
| Coin Mint / Terraced Farm | Casa da Moeda / Fazenda em Terraços |
| Treasury / Provision Storehouse | Tesouraria / Armazém de Provisões |
| Coins / Provisions / Shadow Ink / Jade | Moedas / Provisões / Tinta Sombria / Jade |
| Training Dojo / Squad Courtyard | Dojo de Treinamento / Pátio dos Esquadrões |
| Village Artisan / Artisan's Hut | Artesão da Vila / Cabana do Artesão |
| Alliance / Alliance Lodge / Alliance War | Aliança / Refúgio da Aliança / Guerra de Alianças |
| Gang / Gang War | Grupo / Guerra de Grupos |
| Friendly Duel | Duelo Amistoso |
| Shadow Trials / tier | Provas das Sombras / etapa |
| Season Scroll / premium track | Pergaminho da Temporada / trilha premium |
| Smoke Bomb | Bomba de Fumaça |
| Saboteur / Sabotage / jam | Sabotador / Sabotagem / travar, travamento |
| Infiltration Points | Pontos de Infiltração |
| Raid / attack / raider | incursão / ataque / invasor |
| Warrior / Defense / Shield | guerreiro / defesa / escudo |
| Honor / Power / League | Honra / Poder / Liga |
| Daily chest / streak / skip | baú diário / sequência / curinga |
| Looks | Visuais |
| Research / Upgrade | Pesquisa / Melhoria, melhorar |
| Tile | casa (a até 3 casas) |
| Kite (Kite Raider, Kite-Cutter Ballista) | pipa (Invasor de Pipa, Balista Corta-Pipas) |
| generated (opponent, Gang) | gerado (pelo computador) |
| Village / Settings / Store | vila / Configurações / Loja (nunca "aldeia") |
| Device | aparelho (nunca "dispositivo"; "celular" quando é o telefone) |
| Online play / Sign-ins / Privacy and help | Jogo online / Logins / Privacidade e ajuda |

Kagemura: Ninja Clans é o nome oficial e fica como está, assim como Apple, Google, Game Center, Play Games, App Store e Sign in with Apple. Nomes japoneses de pessoas, Shinobi, Kage e nomes internacionais de escritas podem ser iguais ao inglês. Jade, Chat, Base, Chance, Premium, Online, Replay e OK também são palavras usadas em português. Composições só com parâmetros, símbolos ou abreviaturas de unidade podem ser idênticas. Não se traduzem códigos, URLs, e-mails, IDs, seletores, classes CSS nem valores de recibos das lojas.

Gênero: adjetivos e particípios concordam em gênero, e o jogo não sabe o gênero do jogador nem de um nome inserido (`{name}`, `{building}`). As frases usam verbos (que não variam: `{arg1} entrou na Aliança`), substantivos (`Construção concluída: {arg1}`) ou formas impessoais; botões que o jogador "diz" evitam `obrigado/obrigada` e `pronto/pronta` (`Vamos lá`, `Não quero`). As falas dos bots usam `Valeu` e `Boas-vindas`.

Plural: o CLDR põe 0 na categoria `one` em português, mas no Brasil se diz "0 guerreiros". As mensagens em que o zero pode aparecer têm um ramo `=0` (`Nenhum pagamento restante`). Os decimais escritos no texto usam vírgula (3,5 casas); o jogo formata os demais números no padrão brasileiro (1.234.567; compactos 1,2 mil, 1,5 mi).

Nomes gerados de lugares e Alianças são montados com o substantivo primeiro (`generatedNames: "noun-first"` em `languages.json`): Thunder Peak → Pico do Trovão. As primeiras partes são modificadores invariáveis (do Trovão, Carmesim, Cadente, Nascente) para combinar com substantivos masculinos e femininos. O nome original e a semente continuam guardados sem mudança.

Os preços de compras reais mantêm o formato da loja. Os valores contábeis em dólar americano usam o formato brasileiro, sem conversão de moeda. As datas do servidor registradas em UTC mantêm esse fuso.

Os textos jurídicos mantêm os avisos de rascunho e os dados do editor ainda não preenchidos. A tradução não adota condições nem substitui a revisão do editor. Nas páginas japonesas, como em espanhol e hindi, a tradução substitui o par japonês-inglês; as páginas originais continuam em japonês. As telas do sistema, da Apple e do Google seguem o idioma do sistema.

Veja o REVIEW.json para as coincidências com o inglês revisadas e os avisos de tamanho. Elas não são texto esquecido sem tradução. Nenhum falante nativo revisou esta tradução ainda.
