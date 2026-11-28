'use client'

import { PenLine } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type BorderWidthTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function BorderWidthToken({ icon: Icon = PenLine, ...props }: BorderWidthTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { BorderWidthToken, type BorderWidthTokenProps }
