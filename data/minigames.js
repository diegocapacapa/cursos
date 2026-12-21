/* data/minigames.js — Etapa 5: minigames dos 5 cursos de linguagem.
   Os 3 minigames do Curso Snake continuam embutidos no HTML de data/snake.js
   (motor em js/minigames.js); estes aqui são orientados a dados e o motor os
   injeta no capítulo certo, antes do quiz. Cada definição ensina algo do
   conteúdo do capítulo onde vive — nada de minigame genérico.
   Tipos: 'fill' (completar o código), 'error' (encontrar o erro),
   'order' (organizar os passos), 'choice' (escolher a opção certa).
   - options: 4 opções; correct: índice da certa (0..3); feedbacks: 1 por
     opção, na mesma ordem (o feedback da certa explica o porquê).
   - code: trecho exibido acima das opções (com ___ no 'fill').
   - order: as opções JÁ estão na ordem certa na definição; o motor as
     embaralha na tela e o aluno precisa tocar na sequência 1..4.
   Recompensa: +10 XP, uma única vez por minigame, na chave existente
   cursos_v2_minigame ("curso:mgId") — nenhuma chave nova, nenhuma migração.
   Formato carregado como window.CURSOS_MINIGAMES (array). */
window.CURSOS_MINIGAMES = [
  /* ================= PYTHON ================= */
  {
    id: 'mg-py-completar', course: 'python', chapter: 'python-variaveis', type: 'fill',
    title: 'Complete o código',
    text: 'O programa deve cumprimentar a pessoa pelo nome. Qual pedaço falta no print?',
    code: 'nome = "Ana"\nidade = 17\nprint("Olá,", ___)',
    options: ['nome', '"nome"', 'idade', 'nome + idade'],
    correct: 0,
    feedbacks: [
      'Isso! `nome` é a variável que guarda "Ana" — o print mostra o valor guardado nela.',
      'Quase! Entre aspas, "nome" é só o texto "nome", não a variável. Sem aspas, o Python busca o valor guardado.',
      'O print mostraria 17, não o nome. A pergunta é "Olá," + quem? O nome está na variável `nome`.',
      'Isso daria erro: não dá para somar texto com número. E o print só precisa do nome.',
    ],
  },
  {
    id: 'mg-py-erro', course: 'python', chapter: 'python-condicionais', type: 'error',
    title: 'Encontre o erro',
    text: 'Este programa deveria dizer se a pessoa pode entrar, mas o Python reclama. Qual linha tem o erro?',
    code: 'idade = 16\nif idade >= 18:\nprint("Pode entrar")\nelse:\n    print("Ainda não")',
    options: ['idade = 16', 'if idade >= 18:', 'print("Pode entrar")', 'else:'],
    correct: 2,
    feedbacks: [
      'Essa linha está certa: cria a variável idade com o valor 16.',
      'Essa linha está certa: o if testa se a idade é 18 ou mais.',
      'Achou! Depois do `if`, o comando precisa estar indentado (com espaços na frente). Sem indentação, o Python não sabe que ele pertence ao if — e dá erro.',
      'O else está certo: ele cobre o caso em que a condição é falsa.',
    ],
  },
  {
    id: 'mg-py-ordem', course: 'python', chapter: 'python-loops', type: 'order',
    title: 'Organize as instruções',
    text: 'Para mostrar os números de 1 a 5 com um laço while, em que ordem as instruções precisam acontecer? Toque na ordem certa.',
    options: ['criar o contador: n = 1', 'repetir enquanto n <= 5', 'mostrar o valor de n', 'aumentar o contador: n = n + 1'],
    feedbacks: [
      'Perfeito! Sem o contador criado, não há o que repetir; sem o aumento, o laço nunca terminaria. A ordem é: criar, repetir, mostrar, aumentar.',
    ],
  },
  /* ================= HTML ================= */
  {
    id: 'mg-html-estrutura', course: 'html', chapter: 'html-estrutura', type: 'order',
    title: 'Monte a estrutura da página',
    text: 'Toda página HTML segue a mesma estrutura. Toque nas partes na ordem em que elas aparecem no documento.',
    options: ['<!DOCTYPE html>', '<html>', '<head> com o título', '<body> com o conteúdo'],
    feedbacks: [
      'Perfeito! Primeiro o DOCTYPE avisa que é HTML, depois vem o <html> envolvendo tudo, o <head> com as informações e por fim o <body> com o conteúdo visível.',
    ],
  },
  {
    id: 'mg-html-listas', course: 'html', chapter: 'html-listas', type: 'choice',
    title: 'Qual tag é a certa?',
    text: 'Você quer uma lista numerada: 1. Arroz, 2. Feijão, 3. Macarrão. Qual tag envolve os itens da lista?',
    options: ['<ol>', '<ul>', '<li>', '<table>'],
    correct: 0,
    feedbacks: [
      'Isso! <ol> é a lista ordenada (ordered list) — o navegador numera os itens sozinho.',
      '<ul> é a lista NÃO ordenada: os itens ganham bolinhas, não números.',
      '<li> é cada item da lista, não a lista em si — ele vai DENTRO do <ol> ou do <ul>.',
      '<table> é para tabelas (linhas e colunas), não para listas.',
    ],
  },
  /* ================= CSS ================= */
  {
    id: 'mg-css-cor', course: 'css', chapter: 'css-cores-unidades', type: 'choice',
    title: 'Desafio de estilização',
    text: 'O título da página precisa ficar azul. Qual declaração faz isso?',
    options: ['color: blue;', 'background: blue;', 'font-color: blue;', 'text-color: blue;'],
    correct: 0,
    feedbacks: [
      'Isso! `color` muda a cor do texto. O título fica azul.',
      '`background` pinta o FUNDO do elemento de azul — o texto continuaria da cor que estava.',
      '`font-color` não existe em CSS. A propriedade certa para a cor do texto é `color`.',
      '`text-color` não existe em CSS. A propriedade certa para a cor do texto é `color`.',
    ],
  },
  {
    id: 'mg-css-flex', course: 'css', chapter: 'css-flexbox', type: 'choice',
    title: 'Desafio de estilização',
    text: 'Você tem 3 cartões lado a lado dentro de uma div com display: flex, e quer centralizá-los na horizontal. Qual declaração resolve?',
    options: ['justify-content: center;', 'align-items: center;', 'text-align: center;', 'margin: 0 auto;'],
    correct: 0,
    feedbacks: [
      'Isso! No flexbox, `justify-content` alinha no eixo principal (a horizontal, quando os itens estão em linha).',
      '`align-items` alinha no eixo CRUZADO (a vertical, neste caso) — os cartões ficariam centralizados para cima/baixo, não para os lados.',
      '`text-align` centraliza texto dentro de um bloco, não os cartões de um contêiner flex.',
      '`margin: 0 auto` centraliza o próprio elemento na página, não os filhos dentro dele.',
    ],
  },
  /* ================= JAVASCRIPT ================= */
  {
    id: 'mg-js-completar', course: 'js', chapter: 'js-variaveis', type: 'fill',
    title: 'Complete o código',
    text: 'A cobra comeu uma maçã e ganhou 10 pontos. O que o console.log deve mostrar?',
    code: 'let pontos = 0;\npontos = pontos + 10;\nconsole.log(___);',
    options: ['pontos', '"pontos"', '10', 'pontos + "10"'],
    correct: 0,
    feedbacks: [
      'Isso! `pontos` é a variável — depois da soma ela guarda 10, e o console mostra 10.',
      'Entre aspas, "pontos" é só o texto "pontos". Sem aspas, o JavaScript busca o valor guardado na variável.',
      'Funciona neste caso (mostra 10), mas não usa a variável: se a pontuação mudasse, o código continuaria mostrando 10. O certo é mostrar a variável.',
      'Isso mostraria "1010": o JavaScript junta o número 10 com o texto "10". Não é o que queremos.',
    ],
  },
  {
    id: 'mg-js-erro', course: 'js', chapter: 'js-condicionais', type: 'error',
    title: 'Encontre o erro',
    text: 'Este código deveria deixar entrar só quem tem 18 anos ou mais — mas ele deixa TODO MUNDO entrar. Qual linha tem o erro?',
    code: 'let idade = 20;\nif (idade = 18) {\n  console.log("Pode entrar");\n}',
    options: ['let idade = 20;', 'if (idade = 18) {', 'console.log("Pode entrar");', '}'],
    correct: 1,
    feedbacks: [
      'Essa linha está certa: cria a variável idade com 20.',
      'Achou! Um `=` só ATRIBUI (idade vira 18) e a condição fica sempre verdadeira. Para COMPARAR, o certo é `===`: `if (idade === 18)` — ou melhor, `if (idade >= 18)`.',
      'Essa linha está certa: é só a mensagem de quem pode entrar.',
      'Essa chave está certa: ela fecha o bloco do if.',
    ],
  },
  {
    id: 'mg-js-funcao', course: 'js', chapter: 'js-funcoes', type: 'choice',
    title: 'Qual função devolve o dobro?',
    text: 'Você precisa de uma função que RECEBA um número e DEVOLVA o dobro dele, para usar o resultado depois. Qual delas faz isso?',
    options: [
      'function dobro(n) { return n * 2; }',
      'function dobro(n) { console.log(n * 2); }',
      'function dobro(n) { n * 2; }',
      'function dobro(n) { return "dobro"; }',
    ],
    correct: 0,
    feedbacks: [
      'Isso! O `return` devolve o resultado para quem chamou a função — aí dá para guardar numa variável ou usar numa conta.',
      '`console.log` só MOSTRA o valor na tela, não devolve nada. Quem chamar a função recebe `undefined`.',
      'Sem `return`, a conta é feita e jogada fora: a função devolve `undefined`.',
      'Essa devolve o texto "dobro", não o dobro do número. O return precisa ser `n * 2`.',
    ],
  },
  /* ================= JAVA ================= */
  {
    id: 'mg-java-estrutura', course: 'java', chapter: 'java-estrutura', type: 'choice',
    title: 'Identifique a estrutura',
    text: 'Num programa Java, por onde a execução começa? Qual parte o Java procura primeiro?',
    options: [
      'public static void main(String[] args)',
      'public class Nome',
      'System.out.println(...)',
      'import java.util.*;',
    ],
    correct: 0,
    feedbacks: [
      'Isso! O `main` é o ponto de entrada: é por ele que a JVM começa a executar o programa.',
      'A classe é o molde do programa, mas a execução não começa nela — começa no método `main` dentro dela.',
      '`println` só mostra algo na tela. Ele é um comando, não o ponto de partida do programa.',
      'O `import` só traz código pronto de fora (como o Scanner). Não é por ele que a execução começa.',
    ],
  },
  {
    id: 'mg-java-ordem', course: 'java', chapter: 'java-classes', type: 'order',
    title: 'Organize o código',
    text: 'Para criar uma classe Jogador com nome, pontos e um método para ganhar ponto, em que ordem as partes aparecem no código? Toque na ordem certa.',
    options: ['criar a classe: class Jogador', 'declarar os atributos: nome, pontos', 'criar o construtor', 'escrever o método: ganharPonto()'],
    feedbacks: [
      'Perfeito! A ordem natural é: a classe é o molde, os atributos são os dados, o construtor prepara o objeto e os métodos são as ações dele.',
    ],
  },
];
