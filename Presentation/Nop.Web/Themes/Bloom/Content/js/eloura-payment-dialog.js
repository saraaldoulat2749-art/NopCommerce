(function () {
    'use strict';

    var labels = document.getElementById('eloura-payment-dialog-labels');
    if (!labels || !('HTMLDialogElement' in window) || !HTMLDialogElement.prototype.showModal) return;

    var openers = new WeakMap();

    function openDialog(dialog, opener) {
        if (dialog.open && dialog.matches(':modal')) return;
        if (dialog.open) dialog.close();
        if (opener) openers.set(dialog, opener);
        dialog.showModal();
        document.body.classList.add('eloura-payment-dialog-open');
    }

    function createDialog(id, title) {
        var dialog = document.createElement('dialog');
        dialog.id = id;
        dialog.className = 'eloura-payment-dialog';
        dialog.setAttribute('aria-labelledby', id + '-title');

        var panel = document.createElement('div');
        panel.className = 'eloura-payment-dialog__panel';
        var header = document.createElement('header');
        header.className = 'eloura-payment-dialog__header';
        var heading = document.createElement('h2');
        heading.id = id + '-title';
        heading.textContent = title;
        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'eloura-payment-dialog__close';
        close.setAttribute('data-eloura-payment-close', '');
        close.setAttribute('aria-label', labels.dataset.close);
        close.textContent = '×';
        header.append(heading, close);
        panel.append(header);
        dialog.append(panel);
        return { dialog: dialog, panel: panel };
    }

    function createTrigger(dialogId, title) {
        var trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'eloura-payment-dialog-trigger';
        trigger.dataset.elouraPaymentOpen = dialogId;
        trigger.textContent = title;
        return trigger;
    }

    document.addEventListener('click', function (event) {
        var opener = event.target.closest('[data-eloura-payment-open]');
        if (opener) {
            var dialog = document.getElementById(opener.dataset.elouraPaymentOpen);
            if (dialog) openDialog(dialog, opener);
            return;
        }

        var close = event.target.closest('[data-eloura-payment-close]');
        if (close) {
            var parent = close.closest('dialog');
            if (parent) parent.close();
        }
    });

    document.addEventListener('close', function (event) {
        var dialog = event.target;
        if (!dialog.classList.contains('eloura-payment-dialog') || dialog.open) return;
        if (!document.querySelector('.eloura-payment-dialog[open]')) {
            document.body.classList.remove('eloura-payment-dialog-open');
        }
        var opener = openers.get(dialog);
        if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    }, true);

    // Keep nopCommerce's terms and validation dialogs usable inside a modal dialog.
    if (window.jQuery) {
        window.jQuery(document).on('dialogopen.elouraPayment', '.ui-dialog-content', function () {
            var modal = document.querySelector('.eloura-payment-dialog[open]');
            if (!modal || modal.contains(this)) return;
            var widget = window.jQuery(this).dialog('widget')[0];
            if (!widget) return;
            widget.classList.add('eloura-payment-dialog__nested');
            modal.append(widget);
            var focusTarget = widget.querySelector('.ui-dialog-content, button');
            if (focusTarget) focusTarget.focus({ preventScroll: true });
        });
    }

    // PayPal renders its buttons into the server-rendered dialog without moving its iframe.
    document.querySelectorAll('dialog[data-eloura-auto-open]').forEach(function (dialog) {
        var opener = document.querySelector('[data-eloura-payment-open="' + dialog.id + '"]');
        if (opener) opener.hidden = false;
        openDialog(dialog, opener);
    });

    // Move the existing review and confirmation form together. Form IDs and handlers stay intact.
    var checkout = document.querySelector('.order-confirm-page .page-body.checkout-data');
    if (checkout) {
        var confirm = checkout.querySelector(':scope > .confirm-order');
        var summary = checkout.querySelector(':scope > .order-summary');
        if (confirm && summary) {
            var review = createDialog('eloura-order-review-dialog', labels.dataset.review);
            var reviewTrigger = createTrigger(review.dialog.id, labels.dataset.review);
            confirm.before(reviewTrigger, review.dialog);
            review.panel.append(summary, confirm);
            openDialog(review.dialog, reviewTrigger);
        }
    }

    // One-page checkout loads the review with AJAX. Keep its original step and button IDs.
    var step = document.getElementById('checkout-step-confirm-order');
    var load = document.getElementById('checkout-confirm-order-load');
    var buttons = document.getElementById('confirm-order-buttons-container');
    if (step && load && buttons) {
        var opcReview = createDialog('eloura-opc-review-dialog', labels.dataset.review);
        var opcTrigger = createTrigger(opcReview.dialog.id, labels.dataset.review);
        opcTrigger.hidden = true;
        load.before(opcTrigger, opcReview.dialog);
        opcReview.panel.append(load, buttons);

        function showLoadedReview() {
            if (!load.querySelector('.checkout-data')) return;
            opcTrigger.hidden = false;
            if (!opcReview.dialog.open) openDialog(opcReview.dialog, opcTrigger);
        }

        new MutationObserver(showLoadedReview).observe(load, { childList: true });
        step.addEventListener('click', function (event) {
            if (!event.target.closest('.back-link a')) return;
            if (window.Checkout && window.Checkout.loadWaiting) return;
            if (opcReview.dialog.open) opcReview.dialog.close();
        }, true);
    }
}());
